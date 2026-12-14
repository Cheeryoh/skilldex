import { useEffect, useRef, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { RoleComparison } from "@/app/compare/comparison";
import { IndustryLauncher } from "@/app/industry-launcher";
import { RoleExplorer } from "@/app/role-explorer";
import { TaxonomyOutline } from "@/app/roles/[id]/taxonomy/role-taxonomy-workspace";
import { buildBlueprint } from "@/lib/blueprint";
import { industries, type Industry, type RoleProfile } from "@/lib/contracts";
import { proficiencyLabels } from "@/lib/role-taxonomy";
import { seedRoleTaxonomy } from "@/lib/role-taxonomy-seed";
import { seedRoles } from "@/lib/seed";
import Link from "./link";
import "@/app/globals.css";
import "./demo.css";

const repository = "https://github.com/Cheeryoh/skilldex";
const profiles: RoleProfile[] = seedRoles.map((role) => ({
  ...role,
  taxonomy: seedRoleTaxonomy(role),
  revision: 1,
  status: "draft",
  updatedAt: "2026-01-01T00:00:00.000Z",
}));
const rolesById = new Map(profiles.map((role) => [role.id, role]));
const coverageLabels = { covered: "Covered", gap: "Training gap", unverified: "Unverified" };

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function readRoute() {
  return window.location.hash.slice(1) || "/";
}

function roleIndustry(value: string | null | undefined): Industry | undefined {
  return value && Object.hasOwn(industries, value) ? value as Industry : undefined;
}

function showComparison(industry: Industry, left: string, right: string) {
  window.location.hash = `/compare?${new URLSearchParams({ industry, left, right })}`;
}

function DemoRole({ role, graph }: { role: RoleProfile; graph: boolean }) {
  const rolePath = `/roles/${role.id}`;
  const sample = JSON.stringify({ role, blueprint: buildBlueprint(role.requirements) }, null, 2);

  return (
    <div className="demo-role">
      <header className="section-intro demo-role-header">
        <Link href={graph ? rolePath : `/portals/${role.industry}`}>
          {graph ? "← Back to role overview" : `← Back to ${industries[role.industry].toLowerCase()} workspace`}
        </Link>
        <p>{industries[role.industry]} · {role.site} · {role.level}</p>
        <h1>{role.title}</h1>
        <p>{graph ? "Role taxonomy" : role.summary}</p>
      </header>
      {graph ? <TaxonomyOutline profile={role} /> : (
        <>
          <div className="demo-actions">
            <Link className="button-link" href={`${rolePath}/taxonomy`}>Role taxonomy</Link>
            <Link href={`/compare?industry=${role.industry}&left=${role.id}`}>Compare role</Link>
            <a download={`${role.id}-sample.json`} href={`data:application/json;charset=utf-8,${encodeURIComponent(sample)}`}>Download sample JSON</a>
          </div>
          <section className="surface" aria-labelledby="demo-work-requirements">
            <h2 id="demo-work-requirements">Work requirements</h2>
            <ul className="demo-requirements">
              {role.requirements.map((requirement) => (
                <li key={requirement.id}>
                  <h3>{requirement.skill}</h3>
                  <p>{requirement.task}</p>
                  <p className="demo-label">{proficiencyLabels[requirement.proficiency]} · {coverageLabels[requirement.coverage]}</p>
                  {requirement.evidence && <p className="demo-evidence">Training evidence: {requirement.evidence}</p>}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

function DemoApp() {
  const route = useSyncExternalStore(subscribe, readRoute);
  const previousRoute = useRef(route);
  const main = useRef<HTMLElement>(null);
  const [path, query] = route.split("?", 2);
  const segments = path.replace(/^\//, "").split("/");
  const params = new URLSearchParams(query);
  const portal = segments.length === 2 && segments[0] === "portals" ? roleIndustry(segments[1]) : undefined;
  const role = segments[0] === "roles" && (segments.length === 2 || (segments.length === 3 && segments[2] === "taxonomy"))
    ? rolesById.get(segments[1]) : undefined;
  const compareIndustry = path === "/compare" ? roleIndustry(params.get("industry")) ?? "data-centers" : undefined;
  const title = role?.title ?? (portal ? `${industries[portal]} workspace` : compareIndustry ? "Compare roles" : "Industry demos");

  useEffect(() => {
    document.title = `${title} | SkillDex`;
    if (previousRoute.current !== route) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
      previousRoute.current = route;
    }
  }, [route, title]);

  let content = <section className="surface"><h1>Page unavailable</h1><Link href="/">Open industry demos</Link></section>;
  if (path === "/") {
    content = <IndustryLauncher roles={profiles} publicDemo />;
  } else if (portal) {
    content = <RoleExplorer key={portal} roles={profiles.filter((entry) => entry.industry === portal)} industry={portal} publicDemo />;
  } else if (role) {
    content = <DemoRole role={role} graph={segments[2] === "taxonomy"} />;
  } else if (compareIndustry) {
    content = (
      <RoleComparison
        key={route}
        industry={compareIndustry}
        roles={profiles.filter((entry) => entry.industry === compareIndustry)}
        requestedLeft={params.get("left") ?? undefined}
        requestedRight={params.get("right") ?? undefined}
        onCompare={(left, right) => showComparison(compareIndustry, left, right)}
      />
    );
  }

  return (
    <>
      <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); main.current?.focus(); }}>Skip to content</a>
      <div className="application">
        <aside className="sidebar">
          <Link className="brand" href="/" aria-label="SkillDex home">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>SkillDex</span>
          </Link>
          <nav className="main-nav" aria-label="Main">
            <Link href="/" aria-current={path === "/" ? "page" : undefined}><span className="nav-icon nav-catalog" aria-hidden="true" />Industry demos</Link>
            <a href={repository}>GitHub source</a>
            <a href="https://cheeryoh.com/#projects">Back to portfolio</a>
          </nav>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <span>Workforce standards</span>
            <span className="environment"><span className="status-dot" aria-hidden="true" /> Synthetic demo data</span>
          </header>
          <main className="main-content" id="main-content" tabIndex={-1} ref={main}>{content}</main>
        </div>
      </div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<DemoApp />);
