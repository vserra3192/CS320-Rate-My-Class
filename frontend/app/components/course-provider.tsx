"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { apiUrl, fetchCourseData, sampleCourses, sampleReviews } from "./course-data";
import type { Course, CoursePage, Review } from "./course-data";

const PAGE_SIZE = 20;

type CourseListState = {
  courses: Course[];
  loading: boolean;
  error: string | null;
  count: number;
  nextOffset: number | null;
  offset: number;
  query: string;
};
type CourseList = CourseListState & {
  searchCourses: (query: string) => void;
  previousPage: () => void;
  nextPage: () => void;
};
const initialList: CourseListState = {
  courses: [], loading: true, error: null,
  count: 0, nextOffset: null, offset: 0, query: "",
};
const CourseContext = createContext<CourseList>({
  ...initialList, searchCourses: () => {}, previousPage: () => {}, nextPage: () => {},
});

type CourseDetail = Course & {
  rating_counts?: Record<keyof Course["average_ratings"], Record<string, number>>;
};

export type CoursePageData = { course: CourseDetail; reviews: Review[] };
type CourseResult = CoursePageData | string | null;

const CourseDetailsContext = createContext<{
  results: Record<string, CourseResult>;
  loadCourse: (courseId: string, refresh?: boolean) => Promise<boolean> | undefined;
} | null>(null);

export function CourseProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<CourseListState>(initialList);
  const listRequest = useRef<AbortController | null>(null);

  const fetchPage = useCallback(async (query: string, offset: number, reset = false) => {
    if (!reset && listRequest.current) return;
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;

    setList((current) => reset
      ? { ...initialList, query }
      : { ...current, loading: true, error: null });

    try {
      let page: CoursePage;
      if (apiUrl) {
        const params = new URLSearchParams({
          search: query, limit: String(PAGE_SIZE), offset: String(offset),
        });
        page = await fetchCourseData<CoursePage>(`?${params}`, controller.signal);
      } else {
        const matches = sampleCourses.filter(({ code, title }) =>
          [code, title].some((value) => value?.toLowerCase().includes(query.toLowerCase())),
        );
        const results = matches.slice(offset, offset + PAGE_SIZE);
        const end = offset + results.length;
        page = { count: matches.length, next_offset: end < matches.length ? end : null, results };
      }

      if (controller.signal.aborted) return;
      setList({
        courses: page.results,
        count: page.count,
        nextOffset: page.next_offset,
        offset,
        query,
        loading: false,
        error: null,
      });
    } catch {
      if (!controller.signal.aborted) {
        setList((current) => ({ ...current, loading: false, error: "Could not load classes." }));
      }
    } finally {
      if (listRequest.current === controller) listRequest.current = null;
    }
  }, []);

  useEffect(() => {
    void fetchPage("", 0, true);
    return () => listRequest.current?.abort();
  }, [fetchPage]);

  function searchCourses(query: string) {
    void fetchPage(query.trim(), 0, true);
  }

  function previousPage() {
    if (!list.loading && list.offset > 0) {
      void fetchPage(list.query, Math.max(0, list.offset - PAGE_SIZE));
    }
  }

  function nextPage() {
    if (!list.loading && list.nextOffset !== null) {
      void fetchPage(list.query, list.nextOffset);
    }
  }

  const [results, setResults] = useState<Record<string, CourseResult>>({});
  // Keep in-flight and successful requests available across tab changes.
  const requests = useRef(new Map<string, Promise<CoursePageData>>());

  const loadCourse = useCallback((courseId: string, refresh = false) => {
    if (!refresh && requests.current.has(courseId)) return;

    if (!refresh) setResults((current) => ({ ...current, [courseId]: null }));
    const request = Promise.all([
      fetchCourseData<CourseDetail>(`${courseId}/`),
      fetchCourseData<Review[]>(`${courseId}/reviews/`),
    ]).then(([course, reviews]) => ({ course, reviews }));

    requests.current.set(courseId, request);
    return request.then(
      (data) => {
        if (requests.current.get(courseId) !== request) return true;
        setResults((current) => ({ ...current, [courseId]: data }));
        if (refresh) {
          setList((current) => ({
            ...current,
            courses: current.courses.map((course) => course.id === data.course.id ? data.course : course),
          }));
        }
        return true;
      },
      (error: unknown) => {
        if (requests.current.get(courseId) === request) {
          requests.current.delete(courseId);
          if (!refresh) {
            const message = error instanceof Error ? error.message : "Could not load course data.";
            setResults((current) => ({ ...current, [courseId]: message }));
          }
        }
        return false;
      },
    );
  }, []);

  return (
    <CourseContext.Provider value={{ ...list, searchCourses, previousPage, nextPage }}>
      <CourseDetailsContext.Provider value={{ results, loadCourse }}>
        {children}
      </CourseDetailsContext.Provider>
    </CourseContext.Provider>
  );
}

export function useCourseList() {
  return useContext(CourseContext);
}

export function useCourses() {
  return useCourseList().courses;
}

export function useRefreshCourse() {
  return useContext(CourseDetailsContext)?.loadCourse;
}

export function useCourseDetails(courseId: string): CourseResult {
  const context = useContext(CourseDetailsContext);
  const loadCourse = context?.loadCourse;

  useEffect(() => {
    if (apiUrl) loadCourse?.(courseId);
  }, [courseId, loadCourse]);

  if (!apiUrl) {
    const course = sampleCourses.find(({ id }) => String(id) === courseId);
    return course
      ? { course, reviews: course.id === 1 ? sampleReviews : [] }
      : "Course not found.";
  }

  return context?.results[courseId] ?? null;
}
