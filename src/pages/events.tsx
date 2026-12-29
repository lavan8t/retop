import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarMonth,
  ConfirmationNumber,
  Download,
  LocationOn,
  Schedule,
  Search,
  WorkspacePremium,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { VTOPNetwork } from '../utils/network';
import { EmptyState } from '../components/EmptyState';
import { showAlertDialog } from '../components/ui/AlertDialog';
import { SwfEventsData } from '../types/vtop';
// registerSwfEvent returns raw HTML, so the registration response is parsed here.
import { parseSwfEvents } from '../parsers/events-swf';
import { refreshEventFor } from '../utils/routes';

interface EventsPageProps {
  network: VTOPNetwork;
}

type Tab = 'upcoming' | 'registered';

export const EventsPage: React.FC<EventsPageProps> = ({ network }) => {
  const [data, setData] = useState<SwfEventsData>({
    upcomingEvents: [],
    registeredEvents: [],
    boardMemberCertificates: [],
  });
  const [activeTab, setActiveTab] = useState<Tab>('upcoming');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [registeringId, setRegisteringId] = useState<string | null>(null);

  const loadEvents = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
        // The endpoint parses and caches before returning; never re-parse.
        setData(await network.getSwfEvents(force));
      } catch (e) {
        console.error('SWF events load error:', e);
      } finally {
        setLoading(false);
      }
    },
    [network],
  );

  useEffect(() => {
    void loadEvents(false);
    const onRefresh = () => void loadEvents(true);
    const event = refreshEventFor('events');
    window.addEventListener(event, onRefresh);
    return () => window.removeEventListener(event, onRefresh);
  }, [loadEvents]);

  const query = search.trim().toLowerCase();

  const filteredUpcoming = useMemo(() => {
    if (!query) return data.upcomingEvents;
    return data.upcomingEvents.filter(
      (ev) =>
        ev.title.toLowerCase().includes(query) ||
        ev.association.toLowerCase().includes(query) ||
        ev.venue.toLowerCase().includes(query),
    );
  }, [data.upcomingEvents, query]);

  const filteredRegistered = useMemo(() => {
    if (!query) return data.registeredEvents;
    return data.registeredEvents.filter(
      (ev) =>
        ev.title.toLowerCase().includes(query) ||
        ev.association.toLowerCase().includes(query) ||
        ev.venue.toLowerCase().includes(query),
    );
  }, [data.registeredEvents, query]);

  const handleRegister = async (eventId: string, title: string) => {
    setRegisteringId(eventId);
    try {
      const html = await network.registerSwfEvent(eventId);
      const parsed = parseSwfEvents(html);
      setData(parsed);
      const errMsg = parsed.errorMessage;
      const okMsg =
        parsed.successMessage ||
        (errMsg ? undefined : `Registration updated for ${title}.`);
      await showAlertDialog({
        title: errMsg ? 'Registration Notice' : 'Event Registered',
        message: errMsg || okMsg || 'Registration submitted.',
        variant: errMsg ? 'error' : 'default',
      });
    } catch (e: any) {
      await showAlertDialog({
        title: 'Registration Error',
        message: e?.message || 'Unable to register for event.',
        variant: 'error',
      });
    } finally {
      setRegisteringId(null);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 md:px-6 pb-20 pt-3 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 bg-(--bg-surface) p-1.5 rounded-2xl border border-(--border-dim)/40">
          <button
            type="button"
            onClick={() => setActiveTab('upcoming')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'upcoming'
                ? 'bg-(--accent-base) text-(--text-inverse)'
                : 'text-(--text-muted) hover:text-(--text-main)'
            }`}
          >
            <ConfirmationNumber className="w-4 h-4" />
            <span>Upcoming ({filteredUpcoming.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('registered')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'registered'
                ? 'bg-(--accent-base) text-(--text-inverse)'
                : 'text-(--text-muted) hover:text-(--text-main)'
            }`}
          >
            <WorkspacePremium className="w-4 h-4" />
            <span>Registered ({filteredRegistered.length})</span>
          </button>
        </div>

        <div className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-2xl px-3.5 py-2 flex items-center gap-2 min-w-[240px]">
          <Search className="w-4 h-4 text-(--text-muted) shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events, clubs, venues..."
            className="w-full bg-transparent text-xs text-(--text-main) outline-none"
          />
        </div>
      </div>

      {loading &&
      data.upcomingEvents.length === 0 &&
      data.registeredEvents.length === 0 ? (
        <div className="py-16 text-center text-sm text-(--text-muted)">
          Loading SWF events...
        </div>
      ) : activeTab === 'upcoming' ? (
        filteredUpcoming.length === 0 ? (
          <EmptyState
            icon={ConfirmationNumber}
            msg="No upcoming events"
            subMsg="New SWF club & chapter events open for registration appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredUpcoming.map((ev) => (
              <div
                key={`${ev.eventId}-${ev.serialNo}`}
                className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-4 md:p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-(--accent-base) uppercase tracking-wide truncate">
                      {ev.association}
                    </p>
                    <h3 className="text-base font-bold text-(--text-main) mt-0.5">
                      {ev.title}
                    </h3>
                  </div>
                  {ev.isRegistrationOpen ? (
                    <button
                      type="button"
                      disabled={registeringId === ev.eventId}
                      onClick={() => handleRegister(ev.eventId, ev.title)}
                      className="px-3.5 py-1.5 rounded-xl bg-(--accent-base) text-(--text-inverse) text-xs font-bold shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      {registeringId === ev.eventId
                        ? 'Registering...'
                        : 'Register'}
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-(--bg-main) border border-(--border-dim)/40 text-[11px] font-semibold text-(--text-muted) shrink-0">
                      {ev.registrationStatusText}
                    </span>
                  )}
                </div>

                {ev.description && (
                  <p className="text-xs text-(--text-muted) line-clamp-3">
                    {ev.description}
                  </p>
                )}

                <div className="flex flex-col gap-1.5 text-xs text-(--text-muted) pt-2 border-t border-(--border-dim)/25">
                  <div className="flex items-center gap-2">
                    <CalendarMonth className="w-3.5 h-3.5 shrink-0" />
                    <span>{ev.eventDate}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Schedule className="w-3.5 h-3.5 shrink-0" />
                    <span>{ev.eventTime}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <LocationOn className="w-3.5 h-3.5 shrink-0" />
                    <span>{ev.venue || '—'}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : filteredRegistered.length === 0 ? (
        <EmptyState
          icon={WorkspacePremium}
          msg="No registered events"
          subMsg="Events you have registered for and downloadable certificates appear here."
        />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredRegistered.map((ev) => (
              <div
                key={`${ev.eventId}-${ev.serialNo}`}
                className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-4 md:p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-(--accent-base) uppercase tracking-wide truncate">
                      {ev.association}
                    </p>
                    <h3 className="text-base font-bold text-(--text-main) mt-0.5">
                      {ev.title}
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-500 text-[11px] font-bold shrink-0">
                    {ev.status || 'Registered'}
                  </span>
                </div>

                <div className="flex flex-col gap-1.5 text-xs text-(--text-muted)">
                  <div className="flex items-center gap-2">
                    <CalendarMonth className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {ev.eventDate} • {ev.eventTime}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <LocationOn className="w-3.5 h-3.5 shrink-0" />
                    <span>{ev.venue || '—'}</span>
                  </div>
                </div>

                {(ev.hasCertificate ||
                  ev.hasAchieverCertificate ||
                  ev.certificateStatus) && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-(--border-dim)/25">
                    {ev.hasCertificate && ev.eventId && (
                      <button
                        type="button"
                        onClick={() =>
                          network.downloadSwfCertificate(
                            'participant',
                            ev.eventId,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-(--accent-base) text-(--text-inverse) text-xs font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Certificate</span>
                      </button>
                    )}
                    {ev.hasAchieverCertificate && ev.eventId && (
                      <button
                        type="button"
                        onClick={() =>
                          network.downloadSwfCertificate('achiever', ev.eventId)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-(--bg-main) border border-(--border-dim)/60 text-(--text-main) text-xs font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Achiever Certificate</span>
                      </button>
                    )}
                    {!ev.hasCertificate && ev.certificateStatus && (
                      <span className="text-xs text-(--text-muted)">
                        {ev.certificateStatus}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {data.boardMemberCertificates.length > 0 && (
            <div className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-5 flex flex-col gap-3">
              <h3 className="text-sm font-bold font-expanded text-(--text-main)">
                Board Member Certificates
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.boardMemberCertificates.map((bm, i) => (
                  <div
                    key={`${bm.associationId}-${bm.year}-${i}`}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-(--bg-main) border border-(--border-dim)/40"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-(--text-main) truncate">
                        {bm.clubName}
                      </p>
                      <p className="text-[11px] text-(--text-muted)">
                        {bm.position} • {bm.year}
                      </p>
                    </div>
                    {bm.associationId && (
                      <button
                        type="button"
                        onClick={() =>
                          network.downloadSwfBoardCertificate({
                            associationId: bm.associationId,
                            generatedYear: bm.generatedYear,
                            roleId: bm.roleId,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-(--accent-base) text-(--text-inverse) text-xs font-bold shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
