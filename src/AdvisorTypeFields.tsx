"use client";

import { useId, useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import type { CourseOption, Designation } from "./types";
import {
  designationLabel,
  isValidDesignationSet,
  setNeedsCourses,
  setNeedsDepartment,
} from "./derive";
import { Field, Input, Select, labelBase } from "./ui";

/**
 * The designation field group — the shared, source-of-truth part of the Invite New Advisor form
 * (2026-08-11 model). Controlled: the parent owns the values. Designations are a SET (checkbox
 * multi-select) whose vocabulary + bookable mapping come from `GET /reference/advisor-designations`
 * (the parent fetches it and passes `designations`). The bookable advisory type is DERIVED by the
 * platform — Faculty wins, a set mapping to nothing is "not bookable" — so we render that from data
 * rather than hard-coding names. Shows the role-specific field: Department (Faculty / Department
 * Head) or Courses (Tutor).
 *
 * Departments (v0.4.0): pass `selectedDepartments` + `onDepartmentsChange` and the Department field
 * becomes a searchable multi-select, because a Faculty member can coordinate more than one
 * department (platform `academic_department_ids`, a set that replaces the whole set on write).
 * Without them the field stays the single `department` select, exactly as in v0.3.x, so a hub can
 * adopt the set when its backend lane returns it.
 */
export function AdvisorTypeFields({
  designations,
  selectedIds,
  onSelectedChange,
  prefix,
  onPrefixChange,
  department,
  onDepartmentChange,
  selectedDepartments,
  onDepartmentsChange,
  courses,
  onCoursesChange,
  catalog,
  departments,
}: {
  designations: Designation[];
  selectedIds: number[];
  onSelectedChange: (ids: number[]) => void;
  prefix: string;
  onPrefixChange: (p: string) => void;
  department: string;
  onDepartmentChange: (d: string) => void;
  /** Multi-department mode: the chosen entries from `departments`. */
  selectedDepartments?: string[];
  onDepartmentsChange?: (d: string[]) => void;
  courses: string[];
  onCoursesChange: (c: string[]) => void;
  catalog: CourseOption[];
  departments: string[];
}) {
  const multiDepartment = selectedDepartments !== undefined && onDepartmentsChange !== undefined;
  const selected = designations.filter((d) => selectedIds.includes(d.id));
  const showDepartment = setNeedsDepartment(selected);
  const showCourses = setNeedsCourses(selected);
  const designationsHintId = `${useId()}-hint`;

  function toggle(id: number) {
    if (selectedIds.includes(id)) {
      onSelectedChange(selectedIds.filter((x) => x !== id));
      return;
    }
    // Enforce the co-designation rule up front so an invalid set is never submitted: a single
    // designation, or exactly {Faculty, Department Head}. Adding anything that would break that
    // switches the selection to just the clicked one (single-select with one allowed pairing).
    const nextIds = [...selectedIds, id];
    const next = designations.filter((d) => nextIds.includes(d.id));
    onSelectedChange(isValidDesignationSet(next) ? nextIds : [id]);
  }

  return (
    <>
      <Field label="Prefix (optional)">
        <Select value={prefix} onChange={(e) => onPrefixChange(e.target.value)}>
          <option value="">No prefix</option>
          <option value="Dr.">Dr.</option>
        </Select>
      </Field>

      {/* A checkbox group is named by its legend (WCAG 1.3.1 / 4.1.2), not by a <label>. */}
      <fieldset className="mb-4 min-w-0 border-0 p-0" aria-describedby={designationsHintId}>
        <legend className={labelBase}>Designations</legend>
        <div className="rounded-lg border border-border bg-transparent p-1">
          {designations.map((d) => (
            <label
              key={d.id}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-hover"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(d.id)}
                onChange={() => toggle(d.id)}
                className="size-4 accent-indigo"
              />
              <span className="text-fg">{designationLabel(d.name)}</span>
            </label>
          ))}
        </div>
        <p id={designationsHintId} className="mt-1.5 text-xs text-muted">
          Pick one designation. Faculty and Department Head are the only two that can be combined.
        </p>
      </fieldset>

      {showDepartment && multiDepartment && (
        <Field label="Departments">
          <SearchMultiSelect
            options={departments}
            selected={selectedDepartments}
            onChange={onDepartmentsChange}
            searchLabel="Search departments"
            placeholder="Search departments…"
            noMatch="No matching departments."
            allAdded="All departments added."
          />
        </Field>
      )}

      {showDepartment && !multiDepartment && (
        <Field label="Department">
          <Select value={department} onChange={(e) => onDepartmentChange(e.target.value)}>
            <option value="" disabled>
              Select a department
            </option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {showCourses && (
        <Field label="Courses">
          <CourseMultiSelect
            catalog={catalog}
            selected={courses}
            onChange={onCoursesChange}
          />
        </Field>
      )}
    </>
  );
}

/* Searchable multi-select over the university's course catalog. The catalog is uploaded when
   the university client is set up (WIRE: Lynn). */
function CourseMultiSelect({
  id,
  catalog,
  selected,
  onChange,
}: {
  /** Set by the wrapping `Field`; lands on the search input so the label click focuses it. */
  id?: string;
  catalog: CourseOption[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const options = useMemo(() => catalog.map((c) => c.name), [catalog]);
  return (
    <SearchMultiSelect
      id={id}
      options={options}
      selected={selected}
      onChange={onChange}
      searchLabel="Search courses"
      placeholder="Search courses…"
      noMatch="No matching courses."
      allAdded="All courses added."
    />
  );
}

/* Chips for the chosen entries, a search box, and the remaining options to add. Used for a
   Tutor's courses and a Faculty / Department Head's departments. */
function SearchMultiSelect({
  id,
  options,
  selected,
  onChange,
  searchLabel,
  placeholder,
  noMatch,
  allAdded,
}: {
  /** Set by the wrapping `Field`; lands on the search input so the label click focuses it. */
  id?: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchLabel: string;
  placeholder: string;
  noMatch: string;
  allAdded: string;
}) {
  const [query, setQuery] = useState("");

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options
      .filter((name) => !selected.includes(name))
      .filter((name) => (q ? name.toLowerCase().includes(q) : true));
  }, [options, selected, query]);

  return (
    <div>
      {selected.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {selected.map((name) => (
            <span
              key={name}
              className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-1 text-xs text-fg"
            >
              {name}
              <button
                type="button"
                onClick={() => onChange(selected.filter((n) => n !== name))}
                className="text-muted hover:text-fg"
                aria-label={`Remove ${name}`}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <Input
          id={id}
          aria-label={searchLabel}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="pl-8"
        />
      </div>

      <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-border-soft">
        {matches.length === 0 ? (
          <p className="px-3 py-2 text-sm text-faint">{query ? noMatch : allAdded}</p>
        ) : (
          matches.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                onChange([...selected, name]);
                setQuery("");
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-muted hover:bg-hover hover:text-fg"
            >
              <Plus className="size-3.5 text-faint" />
              {name}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
