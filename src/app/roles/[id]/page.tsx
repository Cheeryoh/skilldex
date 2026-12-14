import RoleWorkspace from "./role-workspace";

export default async function RoleWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RoleWorkspace key={id} id={id} />;
}
