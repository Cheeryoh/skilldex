import { listRoles } from "@/lib/store";
import { IndustryLauncher } from "./industry-launcher";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const roles = await listRoles();
  return <IndustryLauncher roles={roles} />;
}
