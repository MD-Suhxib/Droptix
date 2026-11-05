import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabase as adminSupabase } from "@/lib/supabase";
import { fakePayment } from "@/lib/fake-payment";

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
                    error: "Authentication required. Please log in to complete payment.",
                },
                { status: 401 }
            );
        }

        const verifiedUserId = user.id;

        const body = await request.json().catch(() => ({}));
        const {
            holdId,
            holdIds,
            amount,
            delayMs,
            shouldFail,
            duplicateCallback,
        } = body;

        const targetHoldIds: number[] =
            Array.isArray(holdIds) && holdIds.length > 0
                ? holdIds.map(Number)
                : holdId
                ? [Number(holdId)]
                : [];

        if (targetHoldIds.length === 0 || !amount) {
            return NextResponse.json(
                {
                    success: false,
                    error: "holdId(s) and amount are required",
                },
                { status: 400 }
            );
        }

        // 2. Security Check: verify that these hold(s) belong to the authenticated user
        const { data: userHolds, error: holdError } = await adminSupabase
            .from("holds")
            .select("id, user_id, user_uuid, status")
            .in("id", targetHoldIds);

        if (holdError || !userHolds || userHolds.length !== targetHoldIds.length) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Could not verify seat holds.",
                },
                { status: 400 }
            );
        }

        const isOwner = userHolds.every(
            (h) => h.user_uuid === verifiedUserId || h.user_id === verifiedUserId
        );

        if (!isOwner) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Unauthorized: You do not own one or more of these seat holds.",
                },
                { status: 403 }
            );
        }

        // 3. Simulate the external payment provider
        const payment = await fakePayment({
            delayMs,
            shouldFail,
        });

        // Simulate a failed payment
        if (payment.status === "FAILED") {
            return NextResponse.json({
                success: false,
                paymentStatus: "FAILED",
                providerPaymentId: payment.providerPaymentId,
            });
        }

        // 4. Send the successful payment callback with verified user ID
        const webhookResponse = await fetch(
            `${new URL(request.url).origin}/api/payments/webhook`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    holdId: targetHoldIds[0],
                    holdIds: targetHoldIds,
                    providerPaymentId: payment.providerPaymentId,
                    amount,
                    status: payment.status,
                    userId: verifiedUserId,
                }),
            }
        );

        const webhookResult = await webhookResponse.json();

        if (!webhookResponse.ok || !webhookResult.success) {
            return NextResponse.json(
                {
                    success: false,
                    paymentStatus: "FAILED",
                    error: webhookResult?.error || "Payment confirmation failed in database",
                    providerPaymentId: payment.providerPaymentId,
                    webhook: webhookResult,
                },
                { status: 400 }
            );
        }

        // Simulate the provider sending the exact same callback twice
        let duplicateResult = null;

        if (duplicateCallback) {
            const duplicateResponse = await fetch(
                `${new URL(request.url).origin}/api/payments/webhook`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        holdId: targetHoldIds[0],
                        holdIds: targetHoldIds,
                        providerPaymentId: payment.providerPaymentId,
                        amount,
                        status: payment.status,
                        userId: verifiedUserId,
                    }),
                }
            );

            duplicateResult = await duplicateResponse.json();
        }

        return NextResponse.json({
            success: true,
            paymentStatus: payment.status,
            providerPaymentId: payment.providerPaymentId,
            webhook: webhookResult,
            duplicateCallback: duplicateResult,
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
