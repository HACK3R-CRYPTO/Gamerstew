import { redirect } from "next/navigation";

/** Legacy /connect route removed — always route to the unified /home sign-in flow. */
export default function ConnectRedirect() {
  redirect("/home?signin=1");
}
