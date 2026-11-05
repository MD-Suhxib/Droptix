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
                    error: "Authentication required. Please log in to cancel tickets.",
                },
                { status: 401 }
            );
        }

        const verifiedUserId = user.id;

        const body = await request.json().catch(() => ({}));
        const { ticketId } = body;

        if (!ticketId) {
            return NextResponse.json(
                {
                    success: false,
                    error: "ticketId is required",
                },
                { status: 400 }
            );
        }

        const numericTicketId = Number(ticketId);
        if (!numericTicketId || isNaN(numericTicketId)) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Valid numeric ticketId is required",
                },
                { status: 400 }
            );
        }

        // 2. Verify ticket ownership
        const { data: ticketRow, error: ticketFetchError } = await adminSupabase
            .from("tickets")
            .select("id, user_id, user_uuid")
            .eq("id", numericTicketId)
            .maybeSingle();

        if (ticketFetchError || !ticketRow) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Ticket not found",
                },
                { status: 404 }
            );
        }

        const isOwner =
            ticketRow.user_uuid === verifiedUserId ||
            ticketRow.user_id === verifiedUserId;

        if (!isOwner) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Unauthorized: You do not own this ticket.",
                },
                { status: 403 }
            );
        }

        const { data, error } = await adminSupabase.rpc("cancel_ticket", {
            p_ticket_id: numericTicketId,
        });

        if (error) {
            return NextResponse.json(
                {
                    success: false,
                    error: error.message,
                },
                { status: 400 }
            );
        }

        const cancellationData = Array.isArray(data) ? data[0] : (data ?? null);

        return NextResponse.json({
            success: true,
            cancellation: cancellationData,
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
