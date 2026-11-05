import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabase as adminSupabase } from "@/lib/supabase";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
    try {
        // 1. Verify authentication session
        const authSupabase = await createClient();
        const {
            data: { user },
            error: authError,
        } = await authSupabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Authentication required. Please sign in to hold seats.",
                },
                { status: 401 }
            );
        }

        const verifiedUserId = user.id; // Verified UUID

        const body = await request.json().catch(() => ({}));
        const { seatId, seatIds, mode = "single", previousSeatId } = body;

        if (!seatId && (!seatIds || !seatIds.length)) {
            return NextResponse.json(
                {
                    success: false,
                    error: "seatId (or seatIds) is required",
                },
                { status: 400 }
            );
        }

        if (!rateLimit(verifiedUserId)) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Too many requests. Try again later.",
                },
                { status: 429 }
            );
        }

        // Fetch current active holds for this verified user
        const { data: userActiveHolds } = await adminSupabase
            .from("holds")
            .select("id, seat_id, expires_at, user_id, user_uuid")
            .or(`user_uuid.eq.${verifiedUserId},user_id.eq.${verifiedUserId}`)
            .eq("status", "ACTIVE");

        const activeHolds = userActiveHolds || [];

        // -------------------------------------------------------------
        // BATCH HOLD: multiple seats
        // -------------------------------------------------------------
        if (seatIds && Array.isArray(seatIds) && seatIds.length > 0) {
            const requestedSeatIds = seatIds.map(Number);

            if (requestedSeatIds.length > 4) {
                return NextResponse.json(
                    {
                        success: false,
                        error: "Maximum 4 seats allowed in cart.",
                    },
                    { status: 400 }
                );
            }

            const results: Array<{
                holdId: number;
                seatId: number;
                seatNumber: string;
                expiresAt: string;
            }> = [];

            // For each requested seat:
            for (const sId of requestedSeatIds) {
                // Fetch seatNumber for this seat
                const { data: seatRow } = await adminSupabase
                    .from("seats")
                    .select("seat_number")
                    .eq("id", sId)
                    .single();

                const seatNum = seatRow?.seat_number || `A-${sId}`;

                // If user already has an active hold for this seat, retain it
                const existingHold = activeHolds.find((h) => h.seat_id === sId);
                if (existingHold) {
                    // Ensure user_uuid is set
                    if (!existingHold.user_uuid) {
                        await adminSupabase
                            .from("holds")
                            .update({ user_uuid: verifiedUserId })
                            .eq("id", existingHold.id);
                    }

                    results.push({
                        holdId: existingHold.id,
                        seatId: existingHold.seat_id,
                        seatNumber: seatNum,
                        expiresAt: existingHold.expires_at,
                    });
                    continue;
                }

                // Call hold_seat for this seat with verified user ID
                const { data, error } = await adminSupabase.rpc("hold_seat", {
                    p_seat_id: sId,
                    p_user_id: verifiedUserId,
                });

                if (error) {
                    const isConflict = error.message.includes("Seat is currently held");
                    return NextResponse.json(
                        {
                            success: false,
                            error: isConflict
                                ? `Seat ${seatNum} is currently held by another user.`
                                : error.message,
                        },
                        { status: isConflict ? 409 : 400 }
                    );
                }

                const holdObj = data?.[0] as Record<string, unknown> | undefined;
                const actualHoldId =
                    (holdObj?.id as number) ??
                    (holdObj?.hold_id as number) ??
                    (holdObj?.p_hold_id as number) ??
                    1;
                const actualExpiresAt =
                    (holdObj?.expires_at as string) ??
                    (holdObj?.expiresAt as string) ??
                    new Date(Date.now() + 5 * 60 * 1000).toISOString();

                // Populate user_uuid on newly created hold
                if (actualHoldId) {
                    await adminSupabase
                        .from("holds")
                        .update({ user_uuid: verifiedUserId })
                        .eq("id", actualHoldId);
                }

                results.push({
                    holdId: actualHoldId,
                    seatId: sId,
                    seatNumber: seatNum,
                    expiresAt: actualExpiresAt,
                });
            }

            return NextResponse.json({
                success: true,
                holds: results,
            });
        }

        // -------------------------------------------------------------
        // SINGLE SEAT HOLD
        // -------------------------------------------------------------
        const numericSeatId = Number(seatId);
        let releasedSeatIds: number[] = [];

        // Check if user already holds the clicked seat
        const sameSeatHold = activeHolds.find(
            (h) => h.seat_id === numericSeatId
        );
        if (sameSeatHold) {
            // Ensure user_uuid is populated
            if (!sameSeatHold.user_uuid) {
                await adminSupabase
                    .from("holds")
                    .update({ user_uuid: verifiedUserId })
                    .eq("id", sameSeatHold.id);
            }

            return NextResponse.json({
                success: true,
                hold: sameSeatHold,
                message: "You already hold this seat.",
            });
        }

        if (mode === "multiple") {
            if (activeHolds.length >= 4) {
                return NextResponse.json(
                    {
                        success: false,
                        error: "Maximum 4 seats allowed in cart. Deselect a seat to choose a different one.",
                    },
                    { status: 400 }
                );
            }
        } else {
            // Single-seat mode: automatically release any previous holds for this user
            const holdsToCancel = activeHolds.filter(
                (h) => h.seat_id !== numericSeatId
            );
            let seatsToRevert: number[] = holdsToCancel.map((h) => h.seat_id);

            // Also include previousSeatId explicitly passed from frontend if different
            if (
                previousSeatId &&
                !seatsToRevert.includes(Number(previousSeatId)) &&
                Number(previousSeatId) !== numericSeatId
            ) {
                seatsToRevert.push(Number(previousSeatId));
            }

            if (holdsToCancel.length > 0) {
                const holdIdsToCancel = holdsToCancel.map((h) => h.id);
                await adminSupabase
                    .from("holds")
                    .update({ status: "CANCELLED" })
                    .in("id", holdIdsToCancel);
            }

            if (seatsToRevert.length > 0) {
                releasedSeatIds = seatsToRevert;
                // Revert previous seats back to AVAILABLE in database
                await adminSupabase
                    .from("seats")
                    .update({ status: "AVAILABLE" })
                    .in("id", seatsToRevert);
            }
        }

        // Atomically hold the newly requested seat
        const { data, error } = await adminSupabase.rpc("hold_seat", {
            p_seat_id: numericSeatId,
            p_user_id: verifiedUserId,
        });

        if (error) {
            const isConflict = error.message.includes("Seat is currently held");
            return NextResponse.json(
                {
                    success: false,
                    error: error.message,
                },
                { status: isConflict ? 409 : 400 }
            );
        }

        const holdObj = data?.[0] as Record<string, unknown> | undefined;
        const actualHoldId =
            (holdObj?.id as number) ??
            (holdObj?.hold_id as number) ??
            (holdObj?.p_hold_id as number);

        // Populate user_uuid on newly created hold
        if (actualHoldId) {
            await adminSupabase
                .from("holds")
                .update({ user_uuid: verifiedUserId })
                .eq("id", actualHoldId);
        }

        return NextResponse.json({
            success: true,
            hold: data?.[0] ?? null,
            swappedFrom: releasedSeatIds.length > 0 ? releasedSeatIds : undefined,
        });
    } catch {
        return NextResponse.json(
            {
                success: false,
                error: "Invalid request",
            },
            { status: 400 }
        );
    }
}
