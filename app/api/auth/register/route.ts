import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabase as adminSupabase } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, fullName } = body;

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email and password are required" },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 6 characters long" },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName || email.split("@")[0],
        },
      },
    });

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 400 }
      );
    }

    // Safety net: ensure profile row exists in public.users
    if (data.user) {
      try {
        await adminSupabase.from("users").upsert(
          {
            id: data.user.id,
            email: data.user.email!,
            full_name: fullName || data.user.user_metadata?.full_name || email.split("@")[0],
          },
          { onConflict: "id" }
        );
      } catch (profileErr) {
        console.error("Profile upsert fallback error:", profileErr);
      }
    }

    return NextResponse.json({
      success: true,
      user: data.user,
      session: data.session,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to register";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}

