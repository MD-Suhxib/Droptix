import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabase as adminSupabase } from "@/lib/supabase";

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const eventId = searchParams.get("eventId") || "1";

        // Try getting verified user first
        let targetUserId = searchParams.get("userId");
        try {
            const authSupabase = await createClient();
            const { data: { user } } = await authSupabase.auth.getUser();
            if (user) {
                targetUserId = user.id;
            }
        } catch {
            // fallback to searchParam if session unavailable
        }

        if (!targetUserId) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Authentication or userId is required",
                },
                { status: 400 }
            );
        }

        const { data, error } = await adminSupabase
            .from("waitlist")
            .select("id, position, status, user_id, user_uuid")
            .eq("event_id", Number(eventId))
            .or(`user_uuid.eq.${targetUserId},user_id.eq.${targetUserId}`)
            .eq("status", "WAITING")
            .maybeSingle();

        if (error) {
            return NextResponse.json(
                {
                    success: false,
                    error: error.message,
                },
                { status: 500 }
            );
        }

        if (!data) {
            return NextResponse.json(
                {
                    success: false,
                    error: "User is not currently in the queue",
                },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            queue: {
                waitlist_id: data.id,
                queue_position: data.position,
                status: data.status,
            },
        });
    } catch {
        return NextResponse.json(
            {
                success: false,
                error: "Failed to fetch queue status",
            },
            { status: 500 }
        );
    }
}
