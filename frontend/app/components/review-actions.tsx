"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { apiUrl, type Review } from "./course-data";
import { useRefreshCourse } from "./course-provider";
import { requestReviewChange } from "./submit-review";

export function useOwnedReviewIds(courseId: number, reviews: Review[]) {
  const [token, setToken] = useState<string | null>(null);
  const [owned, setOwned] = useState<{ token: string; courseId: number; ids: number[] } | null>(null);

  useEffect(() => {
    if (!apiUrl) return;
    const { data: { subscription } } = createClient().auth.onAuthStateChange((_event, session) => {
      setToken(session?.access_token ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!apiUrl || !token) return;
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/courses/${courseId}/reviews/?mine=1`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => response.ok ? response.json() as Promise<number[]> : [])
      .then((ids) => {
        if (!controller.signal.aborted) setOwned({ token, courseId, ids });
      })
      .catch(() => {
        if (!controller.signal.aborted) setOwned(null);
      });
    return () => controller.abort();
  }, [courseId, reviews, token]);

  return owned && owned.token === token && owned.courseId === courseId ? owned.ids : [];
}

export function ReviewActions({ courseId, review }: { courseId: number; review: Review }) {
  const refreshCourse = useRefreshCourse();
  const inFlight = useRef(false);
  const [mode, setMode] = useState<"edit" | "delete" | null>(null);
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const professorComment = review.author_role === "professor";
  const item = professorComment ? "comment" : "review";
  const buttonStyle = "rounded border border-[#dde4dc] px-3 py-1.5 text-sm font-semibold disabled:opacity-60";

  function open(next: "edit" | "delete") {
    setError("");
    setStatus("");
    setComment(review.comment ?? "");
    setMode(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !mode || (mode === "edit" && professorComment && !comment.trim())) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      const path = `reviews/${review.id}/`;
      if (mode === "delete") {
        await requestReviewChange(path, "DELETE");
        setDeleted(true);
      } else {
        await requestReviewChange(path, "PATCH", { comment: comment.trim() });
      }
      setMode(null);
      const refreshed = await refreshCourse?.(String(courseId), true);
      setStatus(refreshed ? "Changes saved." : "Change saved. Reload the page to see it.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the change. Try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className="w-full space-y-2 text-[#18332b]">
      {mode === null && !deleted && (
        <div className="flex gap-2">
          <button type="button" className={buttonStyle} disabled={pending} onClick={() => open("edit")}>Edit comment</button>
          <button type="button" className={buttonStyle} disabled={pending} onClick={() => open("delete")}>Delete {item}</button>
        </div>
      )}
      {mode && (
        <form className="space-y-2" onSubmit={save} aria-busy={pending}>
          {mode === "edit" ? (
            <label className="block text-sm font-semibold">
              Edit comment
              <textarea
                className="mt-1 block w-full rounded border border-[#dde4dc] p-2 font-normal"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                maxLength={1000}
                rows={4}
                required={professorComment}
                disabled={pending}
              />
            </label>
          ) : (
            <p className="text-sm">
              {professorComment ? "Delete this comment?" : "Delete this review and its ratings?"}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              className={buttonStyle}
              disabled={pending || (mode === "edit" && professorComment && !comment.trim())}
            >
              {mode === "edit" ? "Save comment" : `Confirm delete ${item}`}
            </button>
            <button type="button" className={buttonStyle} disabled={pending} onClick={() => { setMode(null); setError(""); }}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {status && <p role="status" className="text-sm text-[#16734c]">{status}</p>}
    </div>
  );
}
