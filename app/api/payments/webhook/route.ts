import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function POST(request: Request) {
    try {
        const body = await request.json();

        const {
            holdId,
            holdIds,
            providerPaymentId,
            amount,
            status,
        } = body;

        const targetHoldIds: number[] =
            Array.isArray(holdIds) && holdIds.length > 0
                ? holdIds.map(Number)
                : holdId
                ? [Number(holdId)]
                : [];

        if (targetHoldIds.length === 0 || !providerPaymentId || !amount || !status) {
            return NextResponse.json(
                {
                    success: false,
                    error: "holdId(s), providerPaymentId, amount and status are required",
                },
                { status: 400 }
            );
        }

        if (status === "FAILED") {
            return NextResponse.json({
                success: true,
                message: "Payment failed",
            });
        }

        if (status !== "PAID") {
            return NextResponse.json(
                {
                    success: false,
                    error: "Invalid payment status",
                },
                { status: 400 }
            );
        }

        // Multi-seat confirmation
        const confirmedTicketIds: number[] = [];
        let primaryPaymentRecord: Record<string, unknown> = {};

        for (let i = 0; i < targetHoldIds.length; i++) {
            const currentHoldId = targetHoldIds[i];
            const currentPaymentId =
                targetHoldIds.length > 1
                    ? `${providerPaymentId}-H${currentHoldId}`
                    : providerPaymentId;
            const perSeatAmount = Math.round(Number(amount) / targetHoldIds.length);

            const { data, error } = await supabase.rpc("confirm_payment", {
                p_hold_id: currentHoldId,
                p_provider_payment_id: currentPaymentId,
                p_amount: perSeatAmount,
            });

            if (error) {
                console.error(`Error confirming hold #${currentHoldId}:`, error);
                return NextResponse.json(
                    {
                        success: false,
                        error: `Payment failed for hold #${currentHoldId}: ${error.message}. (Note: If using multi-seat checkout, ensure PostgreSQL check_ticket_limit allows up to 4 tickets).`,
                    },
                    { status: 400 }
                );
            }

            const paymentRecord =
                (Array.isArray(data) ? data[0] : (data ?? {})) || {};

            if (i === 0) {
                primaryPaymentRecord = paymentRecord;
            }

            let ticketId =
                paymentRecord.ticket_id ??
                paymentRecord.ticketId ??
                paymentRecord.ticket?.id ??
                paymentRecord.id;

            // Fallback: query payments table by provider_payment_id
            if (!ticketId) {
                const { data: paymentRow } = await supabase
                    .from("payments")
                    .select("ticket_id")
                    .eq("provider_payment_id", currentPaymentId)
                    .maybeSingle();

                if (paymentRow?.ticket_id) {
                    ticketId = paymentRow.ticket_id;
                }
            }

            // Fallback: query tickets table by seat_id from the hold
            if (!ticketId) {
                const { data: holdRow } = await supabase
                    .from("holds")
                    .select("seat_id")
                    .eq("id", currentHoldId)
                    .maybeSingle();

                if (holdRow?.seat_id) {
                    const { data: ticketRow } = await supabase
                        .from("tickets")
                        .select("id")
                        .eq("seat_id", holdRow.seat_id)
                        .eq("status", "CONFIRMED")
                        .order("created_at", { ascending: false })
                        .limit(1)
                        .maybeSingle();

                    if (ticketRow?.id) {
                        ticketId = ticketRow.id;
                    }
                }
            }

            if (ticketId) {
                confirmedTicketIds.push(Number(ticketId));

                // Populate user_uuid on the confirmed ticket
                try {
                    const { data: holdRow } = await supabase
                        .from("holds")
                        .select("user_uuid, user_id")
                        .eq("id", currentHoldId)
                        .maybeSingle();

                    const userUuid = holdRow?.user_uuid || body.userId;
                    if (userUuid) {
                        await supabase
                            .from("tickets")
                            .update({ user_uuid: userUuid })
                            .eq("id", ticketId);
                    }
                } catch (ticketUuidErr) {
                    console.error("Error setting ticket user_uuid:", ticketUuidErr);
                }
            }
        }

        return NextResponse.json({
            success: true,
            payment: {
                ...primaryPaymentRecord,
                ticket_id: confirmedTicketIds[0] ?? primaryPaymentRecord.ticket_id,
                ticket_ids: confirmedTicketIds,
            },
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
