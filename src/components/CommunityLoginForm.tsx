"use client";

import { useFormState } from "react-dom";
import SubmitButton from "@/components/SubmitButton";
import { loginCommunity, FormState } from "@/app/komunitas/actions";

function Btn({ gagal }: { gagal?: boolean }) {
  return (
    <SubmitButton gagal={gagal} className="btn-green w-full py-3">Masuk</SubmitButton>
  );
}

export default function CommunityLoginForm() {
  const [state, action] = useFormState<FormState, FormData>(loginCommunity, {});
  return (
    <form action={action} className="space-y-3">
      <div>
        <label className="label">Password</label>
        <input name="password" type="password" required className="field" placeholder="••••••••" />
        <p className="mt-1 text-xs text-gray-400">Password dikirim ke WhatsApp PIC saat daftar.</p>
      </div>
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}
      <Btn gagal={!!state.error} />
    </form>
  );
}
