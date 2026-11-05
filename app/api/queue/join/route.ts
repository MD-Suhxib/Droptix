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
          error: "Authentication required. Please log in to join the queue.",
        },
        { status: 401 }
      );
    }

    const verifiedUserId = user.id;

    const body = await request.json().catch(() => ({}));
    const { eventId = 1 } = body;

    const { data, error } = await adminSupabase.rpc("join_waitlist", {
      p_event_id: Number(eventId),
      p_user_id: verifiedUserId,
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

    const queueRow = data?.[0] as Record<string, unknown> | undefined;
    const waitlistId =
      (queueRow?.id as number) ??
      (queueRow?.waitlist_id as number) ??
      (queueRow?.p_waitlist_id as number);

    // Populate user_uuid
    if (waitlistId) {
      await adminSupabase
        .from("waitlist")
        .update({ user_uuid: verifiedUserId })
        .eq("id", waitlistId);
    }

    return NextResponse.json({
      success: true,
      queue: queueRow ?? null,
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
