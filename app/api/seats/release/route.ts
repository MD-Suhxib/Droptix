import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabase as adminSupabase } from "@/lib/supabase";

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
                    error: "Authentication required. Please sign in to release seats.",
                },
                { status: 401 }
            );
        }

        const verifiedUserId = user.id;
        const body = await request.json().catch(() => ({}));
        const { seatId } = body;

        // Find active holds for this verified user
        let query = adminSupabase
            .from("holds")
            .select("id, seat_id")
            .or(`user_uuid.eq.${verifiedUserId},user_id.eq.${verifiedUserId}`)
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
        const { error: cancelError } = await adminSupabase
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
        const { error: seatError } = await adminSupabase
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
