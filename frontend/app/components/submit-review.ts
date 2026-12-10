"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { apiUrl, type Course, type Review } from "./course-data";
import { useRefreshCourse } from "./course-provider";

type StudentReviewInput = Record<keyof Course["average_ratings"], number> & {
  comment?: string;
  anonymous?: boolean;
};

type ReviewInput = StudentReviewInput | { comment: string };

export async function requestReviewChange(path: string, method: "POST" | "PATCH" | "DELETE", body?: ReviewInput) {
  if (!apiUrl) throw new Error("The reviews API is not configured.");

  const { data, error } = await createClient().auth.getSession();
  if (error || !data.session) throw new Error("Sign in to manage your reviews.");

  const response = await fetch(`${apiUrl}/api/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const commentError = Array.isArray(body?.comment) ? body.comment[0] : null;
    throw new Error(
      typeof body?.detail === "string" ? body.detail
        : typeof commentError === "string" ? commentError
        : "Could not save the change. Try again.",
    );
  }
  return response;
}

export async function submitReview(courseId: number, review: ReviewInput): Promise<Review> {
  const response = await requestReviewChange(`courses/${courseId}/reviews/`, "POST", review);
  return response.json();
}

export function useReviewSubmission(courseId: number) {
  const refreshCourse = useRefreshCourse();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function post(review: ReviewInput) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setPending(true);
    setError("");
    setStatus("");
    try {
      await submitReview(courseId, review);
      const refreshed = await refreshCourse?.(String(courseId), true);
      setStatus(refreshed ? "Posted." : "Posted. Reload the page to see your submission.");
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not post. Try again.");
      return false;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { post, pending, error, status };
}
