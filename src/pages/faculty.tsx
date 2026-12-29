import React, { useCallback, useEffect, useState } from 'react';
import { refreshEventFor } from '../utils/routes';
import {
  Badge,
  Mail,
  MeetingRoom,
  PersonSearch,
  School,
  Search,
  Work,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { VTOPNetwork } from '../utils/network';
import { EmptyState } from '../components/EmptyState';
import { FacultyProfile, FacultySearchHit } from '../types/vtop';
import {
  parseFacultyProfile,
  parseFacultySearchResults,
} from '../parsers/faculty';

interface FacultyPageProps {
  network: VTOPNetwork;
}

export const FacultyPage: React.FC<FacultyPageProps> = ({ network }) => {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<FacultySearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState('');

  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [profile, setProfile] = useState<FacultyProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const runSearch = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (q.length < 3) {
        setError('Enter at least 3 characters of faculty name or ID.');
        return;
      }
      setError('');
      setSearching(true);
      setHasSearched(true);
      try {
        const html = await network.searchFaculty(q);
        const parsed = parseFacultySearchResults(html);
        setHits(parsed);
        if (parsed.length === 1) {
          void openProfile(parsed[0].empId);
        }
      } catch (e: any) {
        setError(e?.message || 'Unable to search faculty directory.');
      } finally {
        setSearching(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [network],
  );

  const openProfile = useCallback(
    async (empId: string) => {
      setSelectedEmpId(empId);
      setLoadingProfile(true);
      try {
        const html = await network.getFacultyProfile(empId);
        setProfile(parseFacultyProfile(html, empId));
      } catch (e: any) {
        setError(e?.message || 'Unable to load faculty profile.');
      } finally {
        setLoadingProfile(false);
      }
    },
    [network],
  );

  useEffect(() => {
    const onRefresh = () => {
      if (query.trim().length >= 3) void runSearch(query);
    };
    const event = refreshEventFor('faculty');
    window.addEventListener(event, onRefresh);
    return () => window.removeEventListener(event, onRefresh);
  }, [query, runSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 md:px-6 pb-20 pt-3 flex flex-col gap-5">
      <form
        onSubmit={handleSubmit}
        className="flex flex-col sm:flex-row gap-3 bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-4"
      >
        <div className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-(--bg-main) border border-(--border-dim)/50">
          <Search className="w-4 h-4 text-(--text-muted) shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search faculty by name (min 3 characters, e.g. Kumar)..."
            className="w-full bg-transparent text-sm text-(--text-main) outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="px-6 py-2.5 rounded-2xl bg-(--accent-base) text-(--text-inverse) text-sm font-bold disabled:opacity-50 hover:opacity-95 transition-opacity cursor-pointer"
        >
          {searching ? 'Searching...' : 'Search'}
        </button>
      </form>

      {error && (
        <div className="px-4 py-3 rounded-2xl bg-(--md-sys-color-error-container) text-(--md-sys-color-on-error-container) text-xs font-semibold">
          {error}
        </div>
      )}

      {!hasSearched && !profile ? (
        <EmptyState
          icon={PersonSearch}
          msg="Search faculty directory"
          subMsg="Look up cabin locations, email addresses, schools, and departments from VTOP HRMS."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 flex flex-col gap-3">
            {searching && hits.length === 0 ? (
              <div className="py-10 text-center text-sm text-(--text-muted)">
                Searching faculty directory...
              </div>
            ) : hits.length === 0 ? (
              <EmptyState
                icon={PersonSearch}
                msg="No matching faculty"
                subMsg={`No VTOP HRMS entries matched "${query.trim()}".`}
              />
            ) : (
              hits.map((hit) => {
                const selected = hit.empId === selectedEmpId;
                return (
                  <button
                    key={hit.empId}
                    type="button"
                    onClick={() => openProfile(hit.empId)}
                    className={`w-full text-left rounded-3xl p-4 border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-(--accent-base)/12 border-(--accent-base)'
                        : 'bg-(--bg-surface) border-(--border-dim)/40 hover:bg-(--bg-highlight)/60'
                    }`}
                  >
                    <p className="text-sm font-bold text-(--text-main)">
                      {hit.name}
                    </p>
                    <p className="text-xs text-(--text-muted) mt-0.5">
                      {hit.designation}
                    </p>
                    <p className="text-[11px] font-medium text-(--accent-base) mt-1">
                      {hit.school} • ID {hit.empId}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-6">
            {loadingProfile ? (
              <div className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-8 text-center text-sm text-(--text-muted)">
                Loading faculty profile...
              </div>
            ) : profile ? (
              <div className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-5 md:p-6 flex flex-col gap-4 sticky top-4">
                <div className="flex items-center gap-4">
                  {profile.photoDataUrl ? (
                    <img
                      src={profile.photoDataUrl}
                      alt={profile.name}
                      className="w-20 h-24 rounded-2xl object-cover border border-(--border-dim)/40 shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-24 rounded-2xl bg-(--bg-main) border border-(--border-dim)/40 flex items-center justify-center shrink-0">
                      <Badge className="w-8 h-8 text-(--text-muted)" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold font-expanded text-(--text-main)">
                      {profile.name}
                    </h2>
                    <p className="text-xs font-semibold text-(--accent-base)">
                      {profile.designation}
                    </p>
                    <p className="text-xs text-(--text-muted) mt-1">
                      Employee ID: {profile.empId}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 text-xs border-t border-(--border-dim)/30 pt-4">
                  {profile.cabin && (
                    <div className="flex items-start gap-2.5">
                      <MeetingRoom className="w-4 h-4 text-(--accent-base) shrink-0 mt-0.5" />
                      <div>
                        <p className="text-(--text-muted)">Cabin</p>
                        <p className="font-semibold text-(--text-main)">
                          {profile.cabin}
                        </p>
                      </div>
                    </div>
                  )}
                  {profile.email && (
                    <div className="flex items-start gap-2.5">
                      <Mail className="w-4 h-4 text-(--accent-base) shrink-0 mt-0.5" />
                      <div>
                        <p className="text-(--text-muted)">Email</p>
                        <a
                          href={`mailto:${profile.email}`}
                          className="font-semibold text-(--text-main) hover:underline"
                        >
                          {profile.email}
                        </a>
                      </div>
                    </div>
                  )}
                  {profile.department && (
                    <div className="flex items-start gap-2.5">
                      <Work className="w-4 h-4 text-(--accent-base) shrink-0 mt-0.5" />
                      <div>
                        <p className="text-(--text-muted)">Department</p>
                        <p className="font-semibold text-(--text-main)">
                          {profile.department}
                        </p>
                      </div>
                    </div>
                  )}
                  {profile.school && (
                    <div className="flex items-start gap-2.5">
                      <School className="w-4 h-4 text-(--accent-base) shrink-0 mt-0.5" />
                      <div>
                        <p className="text-(--text-muted)">School / Centre</p>
                        <p className="font-semibold text-(--text-main)">
                          {profile.school}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-8 text-center text-xs text-(--text-muted)">
                Select a faculty result to view cabin, email, and department.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
