"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { Industry, RoleDetail, RoleSeed } from "@/lib/contracts";
import styles from "./new-role.module.css";

export function NewRole({ roles, industry }: { roles: RoleSeed[]; industry: Industry }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(data)),
      });
      const result = await response.json() as RoleDetail | { error: string };
      if (!response.ok || !("role" in result)) {
        throw new Error("error" in result ? result.error : "Could not create the role draft.");
      }
      router.push(`/roles/${result.role.id}`);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Could not create the role draft.";
      setError(message);
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form className={`surface ${styles.form}`} onSubmit={submit}>
      <label htmlFor="templateId">Role template</label>
      <select id="templateId" name="templateId" defaultValue={roles[0]?.id} required>
        {roles.map((role) => <option key={role.id} value={role.id}>{role.title} · {role.site}</option>)}
      </select>
      <p className={styles.help}>The draft starts with the template’s requirements and taxonomy. Training coverage starts as unverified.</p>
      <label htmlFor="title">Role title</label>
      <input id="title" name="title" maxLength={120} required />
      <div className={styles.details}>
        <div><label htmlFor="level">Level</label><input id="level" name="level" maxLength={80} required /></div>
        <div><label htmlFor="site">Site</label><input id="site" name="site" maxLength={120} required /></div>
      </div>
      <label htmlFor="summary">Role summary</label>
      <textarea id="summary" name="summary" rows={4} maxLength={1200} required />
      <div className={styles.actions}>
        <button type="submit" disabled={pending || roles.length === 0}>{pending ? "Creating draft…" : "Create draft"}</button>
        <Link href={`/portals/${industry}`}>Cancel</Link>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </form>
  );
}
