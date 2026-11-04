import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const { userId, seatId } = body;

        if (!userId) {
            return NextResponse.json(
                {
                    success: false,
                    error: "userId is required to release a hold",
                },
                { status: 400 }
            );
        }

        // Find active holds for this user
        let query = supabase
            .from("holds")
            .select("id, seat_id")
            .eq("user_id", userId)
            .eq("status", "ACTIVE");

        if (seatId) {
            query = query.eq("seat_id", Number(seatId));
        }

        const { data: activeHolds, error: fetchError } = await query;

        if (fetchError) {
            return NextResponse.json(
                {
                    success: false,
                    error: fetchError.message,
                },
                { status: 500 }
            );
        }

        if (!activeHolds || activeHolds.length === 0) {
            return NextResponse.json({
                success: true,
                message: "No active holds found for this user.",
                releasedCount: 0,
            });
        }

        const holdIds = activeHolds.map((h) => h.id);
        const seatIds = activeHolds.map((h) => h.seat_id);

        // 1. Mark holds as CANCELLED
        const { error: cancelError } = await supabase
            .from("holds")
            .update({ status: "CANCELLED" })
            .in("id", holdIds);

        if (cancelError) {
            return NextResponse.json(
                {
                    success: false,
                    error: cancelError.message,
                },
                { status: 500 }
            );
        }

        // 2. Revert seats back to AVAILABLE
        const { error: seatError } = await supabase
            .from("seats")
            .update({ status: "AVAILABLE" })
            .in("id", seatIds)
            .eq("status", "HELD");

        if (seatError) {
            return NextResponse.json(
                {
                    success: false,
                    error: seatError.message,
                },
                { status: 500 }
            );
        }

        return NextResponse.json({
            success: true,
            message: `Successfully released ${seatIds.length} seat(s).`,
            releasedSeatIds: seatIds,
        });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to release seat";
        return NextResponse.json(
            {
                success: false,
                error: message,
            },
            { status: 500 }
        );
    }
}

