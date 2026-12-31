import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MtrlButton, MtrlIcon } from '../components/mtrl';
import { VTOPNetwork } from '../utils/network';
import { EmptyState } from '../components/EmptyState';
import { showAlertDialog } from '../components/ui/AlertDialog';
import { SwfEventsData } from '../types/vtop';
import { parseSwfEvents } from '../parsers/events-swf';
import { refreshEventFor } from '../utils/routes';
import { useAppStore } from '../store/appStore';

interface EventsPageProps {
  network: VTOPNetwork;
}

/** Matches retop-app's grouped card radius helper (18px outer, 4px inner). */
const groupedShape = (index: number, total: number): string => {
  if (total === 1) return 'rounded-[18px]';
  if (index === 0) return 'rounded-t-[18px] rounded-b-[4px]';
  if (index === total - 1) return 'rounded-t-[4px] rounded-b-[18px]';
  return 'rounded-[4px]';
};

/** Title-cases text outside parentheses while preserving bracketed text and short acronyms. */
const formatAssociation = (raw: string): string => {
  if (!raw) return '';
  return raw
    .split(/(\([^)]*\))/)
    .map((part) =>
      part.startsWith('(')
        ? part
        : part
            .split(/(\s+)/)
            .map((tok) =>
              /^[A-Z]{2,5}$/.test(tok)
                ? tok
                : tok
                    .toLowerCase()
                    .replace(/\b([a-z])/g, (m) => m.toUpperCase()),
            )
            .join(''),
    )
    .join('')
    .trim();
};

const EventMetaRow = ({ icon, text }: { icon: string; text: string }) => (
  <div className="flex items-center gap-2 text-xs text-(--mtrl-sys-color-on-surface-variant)">
    <MtrlIcon name={icon} className="text-[15px] shrink-0" />
    <span className="truncate">{text}</span>
  </div>
);

export const EventsPage: React.FC<EventsPageProps> = ({ network }) => {
  const [data, setData] = useState<SwfEventsData>({
    upcomingEvents: [],
    registeredEvents: [],
    boardMemberCertificates: [],
  });
  const search = useAppStore((s) => s.pageSearchQueries.events || '');
  const [loading, setLoading] = useState(true);
  const [registeringId, setRegisteringId] = useState<string | null>(null);

  const loadEvents = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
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

  const hasNothing =
    data.upcomingEvents.length === 0 &&
    data.registeredEvents.length === 0 &&
    data.boardMemberCertificates.length === 0;

  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className="w-full max-w-4xl mx-auto px-5 md:px-8 pb-24 pt-4 flex flex-col gap-5">
        {loading && hasNothing ? (
          <div className="flex flex-col gap-[2px] animate-pulse">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`${groupedShape(i, 3)} h-28 bg-(--mtrl-sys-color-surface-container)`}
              />
            ))}
          </div>
        ) : (
          <>
            <section className="flex flex-col gap-2">
              <h2 className="px-1 text-sm font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                Upcoming
              </h2>
              {filteredUpcoming.length === 0 ? (
                <EmptyState
                  icon={() => (
                    <MtrlIcon
                      name="confirmation_number"
                      className="text-[40px]"
                    />
                  )}
                  msg="No upcoming events"
                  subMsg="New SWF club & chapter events open for registration appear here."
                />
              ) : (
                <div className="flex flex-col gap-[2px]">
                  {filteredUpcoming.map((ev, i) => (
                    <article
                      key={`${ev.eventId}-${ev.serialNo}`}
                      className={`${groupedShape(i, filteredUpcoming.length)} bg-(--mtrl-sys-color-surface-container-low) hover:bg-(--mtrl-sys-color-surface-container) transition-colors px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                    >
                      <div className="min-w-0 flex flex-col gap-1">
                        <h3 className="text-[16px] font-bold leading-snug text-(--mtrl-sys-color-on-surface)">
                          {ev.title}
                        </h3>
                        {ev.association && (
                          <p className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant) truncate">
                            {formatAssociation(ev.association)}
                          </p>
                        )}
                        {ev.description && (
                          <p className="text-xs text-(--mtrl-sys-color-on-surface-variant) line-clamp-2 mt-0.5">
                            {ev.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1">
                          {ev.eventDate && (
                            <EventMetaRow
                              icon="calendar_month"
                              text={ev.eventDate}
                            />
                          )}
                          {ev.eventTime && (
                            <EventMetaRow icon="schedule" text={ev.eventTime} />
                          )}
                          {ev.venue && (
                            <EventMetaRow icon="location_on" text={ev.venue} />
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center sm:justify-end">
                        {ev.isRegistrationOpen ? (
                          <MtrlButton
                            variant="filled"
                            size="s"
                            disabled={registeringId === ev.eventId}
                            text={
                              registeringId === ev.eventId
                                ? 'Registering...'
                                : 'Register'
                            }
                            onClick={() => handleRegister(ev.eventId, ev.title)}
                          />
                        ) : (
                          <span className="px-3 py-1 rounded-xl bg-(--mtrl-sys-color-surface-container-highest) text-xs font-bold text-(--mtrl-sys-color-on-surface-variant) shrink-0">
                            {ev.registrationStatusText || 'Closed'}
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {filteredRegistered.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="px-1 text-sm font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                  Registered
                </h2>
                <div className="flex flex-col gap-[2px]">
                  {filteredRegistered.map((ev, i) => (
                    <article
                      key={`${ev.eventId}-${ev.serialNo}`}
                      className={`${groupedShape(i, filteredRegistered.length)} bg-(--mtrl-sys-color-surface-container-low) px-4 py-3.5 flex flex-col gap-2`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <h3 className="text-[16px] font-bold leading-snug text-(--mtrl-sys-color-on-surface)">
                            {ev.title}
                          </h3>
                          {ev.association && (
                            <p className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant) truncate">
                              {formatAssociation(ev.association)}
                            </p>
                          )}
                        </div>
                        <span className="px-3 py-1 rounded-xl bg-(--att-safe-container) text-(--att-safe) text-xs font-bold shrink-0">
                          {ev.status || 'Registered'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        {(ev.eventDate || ev.eventTime) && (
                          <EventMetaRow
                            icon="calendar_month"
                            text={[ev.eventDate, ev.eventTime]
                              .filter(Boolean)
                              .join(' • ')}
                          />
                        )}
                        {ev.venue && (
                          <EventMetaRow icon="location_on" text={ev.venue} />
                        )}
                      </div>

                      {(ev.hasCertificate ||
                        ev.hasAchieverCertificate ||
                        ev.certificateStatus) && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {ev.hasCertificate && ev.eventId && (
                            <MtrlButton
                              variant="filled"
                              size="xs"
                              icon="download"
                              text="Certificate"
                              onClick={() =>
                                network.downloadSwfCertificate(
                                  'participant',
                                  ev.eventId,
                                )
                              }
                            />
                          )}
                          {ev.hasAchieverCertificate && ev.eventId && (
                            <MtrlButton
                              variant="tonal"
                              size="xs"
                              icon="download"
                              text="Achiever Certificate"
                              onClick={() =>
                                network.downloadSwfCertificate(
                                  'achiever',
                                  ev.eventId,
                                )
                              }
                            />
                          )}
                          {!ev.hasCertificate && ev.certificateStatus && (
                            <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                              {ev.certificateStatus}
                            </span>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}

            {data.boardMemberCertificates.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="px-1 text-sm font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                  Board Member Certificates
                </h2>
                <div className="flex flex-col gap-[2px]">
                  {data.boardMemberCertificates.map((bm, i) => (
                    <div
                      key={`${bm.associationId}-${bm.year}-${i}`}
                      className={`${groupedShape(i, data.boardMemberCertificates.length)} flex items-center justify-between gap-3 px-4 py-3 bg-(--mtrl-sys-color-surface-container-low)`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-(--mtrl-sys-color-on-surface) truncate">
                          {bm.clubName}
                        </p>
                        <p className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                          {bm.position} • {bm.year}
                        </p>
                      </div>
                      {bm.associationId && (
                        <MtrlButton
                          variant="tonal"
                          size="xs"
                          icon="download"
                          text="Download"
                          onClick={() =>
                            network.downloadSwfBoardCertificate({
                              associationId: bm.associationId,
                              generatedYear: bm.generatedYear,
                              roleId: bm.roleId,
                            })
                          }
                        />
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};
