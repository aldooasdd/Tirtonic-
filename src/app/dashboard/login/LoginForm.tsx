"use client";

import { useFormState } from "react-dom";
import SubmitButton from "@/components/SubmitButton";
import { login, LoginState } from "../actions";

const initial: LoginState = { error: "" };

function Btn({ gagal }: { gagal?: boolean }) {
  return (
    <SubmitButton gagal={gagal} className="btn-green w-full">Masuk</SubmitButton>
  );
}

export default function LoginForm() {
  const [state, action] = useFormState(login, initial);
  return (
    <form action={action} className="space-y-4">
      {state.error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}
      <input name="password" type="password" required autoFocus placeholder="Password" className="field" />
      <Btn gagal={!!state.error} />
    </form>
  );
}
