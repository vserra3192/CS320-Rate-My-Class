"use client";
import { useState } from "react";
import { ClassResult } from "./components/class-result";
import Image from "next/image";
import { Header } from "./components/header";
import { useCourseList } from "./components/course-provider";

const assetPathPrefix = "/figma";
const imgSearch = `${assetPathPrefix}/eb0a0.svg`;
const imgX = `${assetPathPrefix}/04b91.svg`;
const imgSlidersHorizontal = `${assetPathPrefix}/d8b84.svg`;
const imgChevronDown = `${assetPathPrefix}/eb9cb.svg`;


export default function ClassSearchAndResults() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [workload, setWorkload] = useState("");
  const [collaboration, setCollaboration] = useState("");
  const { courses, loading, error } = useCourseList();
  function getDepartment(code: string | null) {
    return code?.trim().match(/^[A-Z]+/i)?.[0].toUpperCase() ?? "";
  }

  const departments = [...new Set(courses.map(({ code }) => getDepartment(code)))]
    .filter(Boolean)
    .sort();

  const filteredCourses = courses.filter(({ code, title, average_ratings }) => {
    const workloadScore = average_ratings.workload_out_of_class;
    const collaborationScore = average_ratings.group_vs_solo;

    const matchesSearch =
      query === "" ||
      (code ?? "").toLowerCase().includes(query) ||
      title.toLowerCase().includes(query);

    const matchesDepartment =
      department === "" || getDepartment(code) === department;

    const matchesWorkload =
      workload === "" ||
      (workloadScore !== null &&
        (workload === "light" ? workloadScore < 3 : workloadScore >= 3));

    const matchesCollaboration =
      collaboration === "" ||
      (collaborationScore !== null &&
        (collaboration === "solo" ? collaborationScore < 3 : collaborationScore > 3));

    return matchesSearch && matchesDepartment && matchesWorkload && matchesCollaboration;
  });

  const hasFilters = Boolean(query || department || workload || collaboration);
  const matches = hasFilters ? filteredCourses : filteredCourses.slice(0, 6);

  function handleSearch() {
    setQuery(search.trim().toLowerCase());
  }

  return (
    <main className="bg-[#f7f7f2] content-stretch flex flex-col items-start relative size-full" data-node-id="25:3" data-name="Class search and results">
      <Header />
      <div className="content-stretch flex flex-col gap-[28px] items-start overflow-clip px-[64px] py-[44px] relative shrink-0 w-full" data-node-id="25:22" data-name="Search workspace">
        <div className="content-stretch flex gap-[12px] items-center relative shrink-0 w-full" data-node-id="25:27" data-name="Search controls">
          <div className="bg-white border border-[#dde4dc] border-solid content-stretch flex flex-[1_0_0] gap-[12px] h-[50px] items-center min-w-px overflow-clip px-[16px] relative rounded-[8px]" data-node-id="25:33" data-name="Search input">
            <div className="relative shrink-0 size-[18px]" data-node-id="25:893" data-name="search">
              <Image alt="" width={18} height={18} className="absolute block inset-0 max-w-none size-full" src={imgSearch} unoptimized />
            </div>
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleSearch();
                }}
                placeholder="Search classes"
                aria-label="Search classes"
                className="min-w-0 flex-1 border-none bg-transparent text-[15px] text-[#18332b] outline-none placeholder:text-[#69756d]"
              />
            <div className="relative shrink-0 size-[16px]" data-node-id="25:896" data-name="x">
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearch("");
                  setQuery("");
                }}
                className="relative shrink-0 size-[16px] cursor-pointer"
              >
                <Image
                  alt=""
                  width={16}
                  height={16}
                  className="absolute block inset-0 max-w-none size-full"
                  src={imgX}
                  unoptimized
                />
              </button>
            </div>
          </div>
            <button
            onClick={() => handleSearch()}
            type="button"
            className="bg-[#16734c] border border-[#16734c] flex h-[42px] items-center justify-center px-[18px] rounded-[8px] shrink-0 font-semibold text-[14px] text-white cursor-pointer"
            >
              Search Classes
            </button>
        </div>
        <div className="content-stretch flex gap-[12px] items-center overflow-clip relative shrink-0 w-full" data-node-id="25:39" data-name="Filter controls">
          <div className="relative shrink-0 size-[18px]" data-node-id="25:899" data-name="sliders-horizontal">
            <Image alt="" width={18} height={18} className="absolute block inset-0 max-w-none size-full" src={imgSlidersHorizontal} unoptimized />
          </div>
          <select
            aria-label="Department"
            className="h-[40px] rounded-[8px] border border-[#dde4dc] bg-white px-[14px] text-[13px]"
            value={department}
            onChange={(event) => setDepartment(event.target.value)}
          >
            <option value="">Department: Any</option>
            {departments.map((subject) => (
              <option key={subject} value={subject}>
                {subject}
              </option>
            ))}
          </select>

          <select
            aria-label="Workload"
            className="h-[40px] rounded-[8px] border border-[#dde4dc] bg-white px-[14px] text-[13px]"
            value={workload}
            onChange={(event) => setWorkload(event.target.value)}
          >
            <option value="">Workload: Any</option>
            <option value="light">Light</option>
            <option value="heavy">Heavy</option>
          </select>

          <select
            aria-label="Collaboration"
            className="h-[40px] rounded-[8px] border border-[#dde4dc] bg-white px-[14px] text-[13px]"
            value={collaboration}
            onChange={(event) => setCollaboration(event.target.value)}
          >
            <option value="">Collaboration: Any</option>
            <option value="solo">Mostly solo</option>
            <option value="group">Mostly group</option>
          </select>

          <button
            type="button"
            className="font-semibold text-[13px] text-[#16734c]"
            onClick={() => {
              setSearch("");
              setQuery("");
              setDepartment("");
              setWorkload("");
              setCollaboration("");
            }}
          >
            Reset
          </button>
        </div>
        {!process.env.NEXT_PUBLIC_API_URL && <p className="text-sm text-[#69756d]">Sample course data</p>}
        <div className="bg-white border border-[#dde4dc] border-solid content-stretch flex flex-col items-start overflow-clip relative rounded-[12px] shrink-0 w-full" data-node-id="25:62" data-name="Class comparison list">
          <div className="[word-break:break-word] bg-[#f1f3ee] content-stretch flex font-semibold gap-[24px] items-center not-italic overflow-clip px-[24px] py-[18px] relative shrink-0 w-full" data-node-id="25:63" data-name="List headings">
            <p className="leading-[normal] relative shrink-0 text-[#69756d] text-[12px] w-[292px]" data-node-id="25:64">{`CLASS & PROFESSOR`}</p>
            <p className="leading-[normal] relative shrink-0 text-[#69756d] text-[12px] w-[94px]" data-node-id="25:65">
              OVERALL
            </p>
            <div className="leading-[0] relative shrink-0 text-[#18332b] text-[13px] w-[180px]" data-node-id="25:66">
              <p className="leading-[1.4] mb-0">Group vs solo</p>
              <p className="leading-[1.4]">work</p>
            </div>
            <div className="leading-[0] relative shrink-0 text-[#18332b] text-[13px] w-[180px]" data-node-id="25:67">
              <p className="leading-[1.4] mb-0">Amount of</p>
              <p className="leading-[1.4]">presentations</p>
            </div>
            <div className="leading-[0] relative shrink-0 text-[#18332b] text-[13px] w-[180px]" data-node-id="25:68">
              <p className="leading-[1.4] mb-0">Workload</p>
              <p className="leading-[1.4]">in class</p>
            </div>
            <div className="leading-[0] relative shrink-0 text-[#18332b] text-[13px] w-[180px]" data-node-id="25:69">
              <p className="leading-[1.4] mb-0">Workload</p>
              <p className="leading-[1.4]">out of class</p>
            </div>
          </div>
          {loading && <p className="p-6" role="status">Loading classes…</p>}
          {error && <p className="p-6" role="alert">{error}</p>}
          {!loading && !error && matches.length === 0 && <p className="p-6">No courses found.</p>}
          {matches.map((course) => (
            <ClassResult
              key={course.id}
              courseId={course.id}
              code={course.code}
              title={course.title}
              professor={course.professor}
              credits={course.credits}
              reviewCount={course.review_count}
              overall={course.average_ratings.overall_rating}
              groupWork={course.average_ratings.group_vs_solo}
              presentations={course.average_ratings.presentations}
              inClassWorkload={course.average_ratings.workload_in_class}
              outOfClassWorkload={course.average_ratings.workload_out_of_class}
            />
          ))}
        </div>
      </div>
    </main>
  );
}
