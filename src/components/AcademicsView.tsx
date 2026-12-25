import { useMemo, useState } from 'react';
import { MapPin, MessageSquare, Plus, Trash2 } from 'lucide-react';
import {
  ACADEMIC_FACULTIES,
  ACADEMIC_PROCEDURES,
  OAU_GRADE_SCALE,
  classifyOauCgpa,
} from '../data/oauCampusData';
import ClassTimetableCard from './ClassTimetableCard';
import type { AttachedContext, MapNavigationRequest } from '../types';

interface AcademicsViewProps {
  userUid: string;
  onAskChat: (context: AttachedContext, prompt?: string) => void;
  onOpenMapRoute: (req: MapNavigationRequest) => void;
}

interface CourseRow {
  id: string;
  code: string;
  units: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
}

const GRADE_POINTS: Record<CourseRow['grade'], number> = {
  A: 5,
  B: 4,
  C: 3,
  D: 2,
  E: 1,
  F: 0,
};

const INITIAL_COURSES: CourseRow[] = [
  { id: 'c1', code: 'MTH 101', units: 4, grade: 'A' },
  { id: 'c2', code: 'CHM 101', units: 4, grade: 'B' },
  { id: 'c3', code: 'PHY 101', units: 3, grade: 'B' },
  { id: 'c4', code: 'CSC 201', units: 3, grade: 'A' },
  { id: 'c5', code: 'SER 001', units: 2, grade: 'A' },
];

export default function AcademicsView({ userUid, onAskChat, onOpenMapRoute }: AcademicsViewProps) {
  const [courses, setCourses] = useState<CourseRow[]>(INITIAL_COURSES);
  const [prevUnits, setPrevUnits] = useState<string>('0');
  const [prevCgpa, setPrevCgpa] = useState<string>('0.00');
  const [facultyQuery, setFacultyQuery] = useState('');

  const { semesterGpa, semesterUnits, cumulativeCgpa, classification } = useMemo(() => {
    const semUnits = courses.reduce((sum, c) => sum + (Number(c.units) || 0), 0);
    const semPoints = courses.reduce(
      (sum, c) => sum + (Number(c.units) || 0) * GRADE_POINTS[c.grade],
      0,
    );
    const semGpa = semUnits > 0 ? semPoints / semUnits : 0;

    const pUnits = Math.max(0, Number(prevUnits) || 0);
    const pCgpa = Math.max(0, Math.min(5, Number(prevCgpa) || 0));
    const totalUnits = semUnits + pUnits;
    const totalPoints = semPoints + pUnits * pCgpa;
    const cgpa = totalUnits > 0 ? totalPoints / totalUnits : 0;

    return {
      semesterGpa: semGpa,
      semesterUnits: semUnits,
      cumulativeCgpa: cgpa,
      classification: classifyOauCgpa(cgpa),
    };
  }, [courses, prevUnits, prevCgpa]);

  const filteredFaculties = useMemo(() => {
    const q = facultyQuery.trim().toLowerCase();
    if (!q) return ACADEMIC_FACULTIES;
    return ACADEMIC_FACULTIES.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.nickname.toLowerCase().includes(q) ||
        f.departments.some((d) => d.toLowerCase().includes(q)),
    );
  }, [facultyQuery]);

  const addCourse = () => {
    setCourses((prev) => [
      ...prev,
      { id: `c-${Date.now()}`, code: `COURSE ${prev.length + 1}`, units: 3, grade: 'B' },
    ]);
  };

  const updateCourse = (id: string, patch: Partial<CourseRow>) => {
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeCourse = (id: string) => {
    setCourses((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 sm:p-6">
        <p className="text-xs text-[#6B7280] dark:text-slate-400">
          OAU 5.0 Grading Scale · Faculties &amp; Regulations
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2942] dark:text-white mt-1">
          Academic Information &amp; GPA Planner
        </h1>
        <p className="text-sm text-[#4B5563] dark:text-slate-300 mt-2 max-w-3xl leading-relaxed">
          Calculate your Harmattan or Rain semester GPA, project your cumulative CGPA under Obafemi Awolowo University&apos;s 5.0 scale, save your weekly class timetable, and review academic procedures across faculties.
        </p>
      </div>

      {/* Personal Class Timetable */}
      <ClassTimetableCard userUid={userUid} onOpenMapRoute={onOpenMapRoute} />

      {/* GPA Calculator + 5.0 Scale Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#0F2942]/10 dark:border-slate-800">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
                OAU 5.0 GPA &amp; CGPA Calculator
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-slate-400">
                Adjust course units and grades to simulate your standing.
              </p>
            </div>
            <button
              type="button"
              onClick={addCourse}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Course
            </button>
          </div>

          {/* Summary Readout */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8F8F6] dark:bg-slate-800/70 rounded-xl p-4 tabular-nums">
            <div>
              <p className="text-xs text-[#6B7280] dark:text-slate-400">Semester GPA</p>
              <p className="font-display text-2xl font-bold text-[#0F2942] dark:text-white mt-0.5">
                {semesterGpa.toFixed(2)}
              </p>
              <p className="text-xs text-[#6B7280] dark:text-slate-400">{semesterUnits} units</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280] dark:text-slate-400">Projected CGPA</p>
              <p className="font-display text-2xl font-bold text-[#B8860B] dark:text-amber-400 mt-0.5">
                {cumulativeCgpa.toFixed(2)}
              </p>
              <p className="text-xs text-[#6B7280] dark:text-slate-400">Out of 5.00</p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280] dark:text-slate-400">Classification</p>
              <p className="text-sm font-bold text-[#111827] dark:text-white mt-1">
                {classification.label}
              </p>
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                {classification.summary}
              </p>
            </div>
          </div>

          {/* Prior Standing */}
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-[#4B5563] dark:text-slate-300 space-y-1">
              <span>Previous Total Units (optional)</span>
              <input
                type="number"
                min={0}
                max={300}
                value={prevUnits}
                onChange={(e) => setPrevUnits(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-sm font-mono tabular-nums text-[#111827] dark:text-white"
              />
            </label>
            <label className="text-xs text-[#4B5563] dark:text-slate-300 space-y-1">
              <span>Previous CGPA (optional)</span>
              <input
                type="number"
                min={0}
                max={5}
                step="0.01"
                value={prevCgpa}
                onChange={(e) => setPrevCgpa(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-sm font-mono tabular-nums text-[#111827] dark:text-white"
              />
            </label>
          </div>

          {/* Course Rows */}
          <div className="space-y-2">
            {courses.map((row) => (
              <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  aria-label="Course code"
                  value={row.code}
                  onChange={(e) => updateCourse(row.id, { code: e.target.value })}
                  className="col-span-5 min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-sm font-medium text-[#111827] dark:text-white"
                />
                <select
                  aria-label="Course units"
                  value={row.units}
                  onChange={(e) => updateCourse(row.id, { units: Number(e.target.value) })}
                  className="col-span-3 min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-2.5 text-sm font-mono tabular-nums text-[#111827] dark:text-white"
                >
                  {[1, 2, 3, 4, 5, 6].map((u) => (
                    <option key={u} value={u}>
                      {u} {u === 1 ? 'Unit' : 'Units'}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Course grade"
                  value={row.grade}
                  onChange={(e) =>
                    updateCourse(row.id, { grade: e.target.value as CourseRow['grade'] })
                  }
                  className="col-span-3 min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-2.5 text-sm font-mono font-semibold text-[#0F2942] dark:text-amber-300"
                >
                  {(['A', 'B', 'C', 'D', 'E', 'F'] as const).map((g) => (
                    <option key={g} value={g}>
                      {g} ({GRADE_POINTS[g]})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => removeCourse(row.id)}
                  disabled={courses.length <= 1}
                  className="col-span-1 min-h-[44px] flex items-center justify-center rounded-xl text-[#6B7280] hover:text-red-600 disabled:opacity-30 cursor-pointer"
                  aria-label={`Remove ${row.code}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onAskChat(
                {
                  title: `GPA Plan: ${semesterGpa.toFixed(2)} Semester GPA / ${cumulativeCgpa.toFixed(2)} CGPA`,
                  detail: `${semesterUnits} semester units · ${classification.label}`,
                },
                `My simulated OAU semester GPA is ${semesterGpa.toFixed(2)} across ${semesterUnits} units (projected CGPA ${cumulativeCgpa.toFixed(2)}, ${classification.label}). What practical advice do you have to strengthen or protect my standing?`,
              )
            }
            className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/20 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Ask ChatOAU to Review Academic Plan
          </button>
        </section>

        {/* Grade Scale & Procedures */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5">
            <h2 className="font-display text-lg font-bold text-[#0F2942] dark:text-white mb-3">
              Official OAU 5.0 Grading Scale
            </h2>
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="border-b border-[#0F2942]/10 dark:border-slate-800 text-xs text-[#6B7280] dark:text-slate-400 text-left">
                  <th className="pb-2 font-medium">Grade</th>
                  <th className="pb-2 font-medium">Score %</th>
                  <th className="pb-2 font-medium">Points</th>
                  <th className="pb-2 font-medium">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F2942]/8 dark:divide-slate-800">
                {OAU_GRADE_SCALE.map((g) => (
                  <tr key={g.grade}>
                    <td className="py-2 font-mono font-bold text-[#0F2942] dark:text-amber-400">
                      {g.grade}
                    </td>
                    <td className="py-2 font-mono text-[#374151] dark:text-slate-300">{g.range}</td>
                    <td className="py-2 font-mono font-semibold text-[#111827] dark:text-white">
                      {g.points}.0
                    </td>
                    <td className="py-2 text-[#4B5563] dark:text-slate-300">{g.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
              Key Academic Regulations
            </h2>
            <div className="divide-y divide-[#0F2942]/10 dark:divide-slate-800">
              {ACADEMIC_PROCEDURES.map((proc) => (
                <div key={proc.title} className="py-3 first:pt-0 last:pb-0">
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-white">
                    {proc.title}
                  </h3>
                  <p className="text-xs text-[#4B5563] dark:text-slate-300 mt-1 leading-relaxed">
                    {proc.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Faculties & Departments */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F2942] dark:text-white">
              OAU Faculties &amp; Departments
            </h2>
            <p className="text-xs sm:text-sm text-[#6B7280] dark:text-slate-400">
              Search any faculty or course of study to locate its campus wing.
            </p>
          </div>
          <input
            type="text"
            value={facultyQuery}
            onChange={(e) => setFacultyQuery(e.target.value)}
            placeholder="Filter by faculty or department..."
            className="w-full sm:w-72 min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredFaculties.map((fac) => (
            <div
              key={fac.name}
              className="rounded-2xl border border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-800/50 p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <p className="text-xs text-[#6B7280] dark:text-slate-400 tabular-nums">
                  {fac.nickname} · {fac.degreeDuration}
                </p>
                <h3 className="font-display text-base font-bold text-[#0F2942] dark:text-white mt-0.5">
                  {fac.name}
                </h3>
                <p className="text-xs text-[#4B5563] dark:text-slate-300 mt-2 leading-relaxed">
                  {fac.departments.join(' · ')}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-[#0F2942]/10 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => onOpenMapRoute({ toId: fac.locationId })}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Map
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskChat(
                      {
                        title: fac.name,
                        detail: `${fac.nickname} · ${fac.degreeDuration}`,
                        locationId: fac.locationId,
                      },
                      `Tell me about studying in ${fac.name} at OAU and key departments or facilities there.`,
                    )
                  }
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0F2942] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Ask AI
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
