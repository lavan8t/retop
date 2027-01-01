import React, { useState, useEffect, useRef } from 'react';
import {
  MtrlButton,
  MtrlCheckbox,
  MtrlIconButton,
  MtrlLoadingIndicator,
  MtrlProgress,
  MtrlTextField,
} from '../mtrl';
import {
  VtopClient,
  VtopCampus,
  CaptchaData,
  RecaptchaRequiredError,
  RECAPTCHA_REQUIRED,
  type LoginResult,
} from '../../utils/vtopClient';
import {
  syncStudentData,
  CachedUser,
  SyncProgress,
} from '../../utils/syncOrchestrator';
import { removeStorageKeys } from '../../utils/storageAdapter';
import {
  clearSavedCredentials,
  loadSavedCredentials,
  saveCredentials,
} from '../../utils/savedCredentials';
import {
  normalizeCaptcha,
  normalizeUsername,
  routeServerError,
  validateLogin,
  type LoginField,
} from '../../utils/loginValidation';
import {
  loadRegularCaptcha,
  regularCaptchaRetryMessage,
  REGULAR_CAPTCHA_EXHAUSTED_MESSAGE,
} from '../../utils/regularCaptchaRetry';

const LEGACY_REMEMBERED_USER_KEY = 'retop_remembered_username';

export interface VtopLoginCardProps {
  initialCampus?: VtopCampus;
  onLoginSuccess: (user: CachedUser, client: VtopClient) => void;
  onCancel?: () => void;
  title?: React.ReactNode;
  subtitle?: string;
  /**
   * Download every module into the offline cache before handing over. Offline and
   * standalone surfaces need it; the live login takeover does not, because the
   * dashboard entry fetches the same data through VTOPNetwork anyway.
   */
  syncAfterLogin?: boolean;
}

export const VtopLoginCard: React.FC<VtopLoginCardProps> = ({
  initialCampus = 'vellore',
  onLoginSuccess,
  onCancel,
  title = 'retop',
  subtitle = 'vtop login',
  syncAfterLogin = true,
}) => {
  const [campus, setCampus] = useState<VtopCampus>(initialCampus);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [captchaInput, setCaptchaInput] = useState('');
  // Kept in step with captchaInput at every write site: an effect-based sync
  // can overwrite a freshly solved answer on a later render.
  const captchaInputRef = useRef('');
  const [captchaData, setCaptchaData] = useState<CaptchaData | null>(null);
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorFields, setErrorFields] = useState<LoginField[]>([]);

  const [usernameWiggle, setUsernameWiggle] = useState(false);
  const [passwordWiggle, setPasswordWiggle] = useState(false);
  const [captchaWiggle, setCaptchaWiggle] = useState(false);
  const [isTitleHovered, setIsTitleHovered] = useState(false);
  const [isSolvingCaptcha, setIsSolvingCaptcha] = useState(false);
  const [savePassword, setSavePassword] = useState(false);
  const [otpContext, setOtpContext] = useState<
    LoginResult['otpContext'] | null
  >(null);
  const [otpCode, setOtpCode] = useState('');

  const captchaImgRef = useRef<HTMLImageElement | null>(null);

  // Request sequencing to guarantee only the latest captcha response updates state
  const activeSeqRef = useRef<number>(0);
  const hasMountedRef = useRef<boolean>(false);
  const solvingJobRef = useRef<{ cancelled: boolean } | null>(null);

  // A refreshed image needs a fresh answer: install it in state, drop the old
  // answer from both state and ref, then let the auto-solve effect refill the
  // ref. The caller must use the returned answer for the next POST.
  const awaitSolvedCaptcha = async (next: CaptchaData): Promise<string> => {
    setCaptchaData(next);
    setCaptchaInput('');
    captchaInputRef.current = '';
    for (let i = 0; i < 30; i++) {
      const solved = normalizeCaptcha(captchaInputRef.current);
      if (solved.length >= 6) return solved;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return '';
  };

  // The effect below runs after commit, before a fresh image may have loaded,
  // so also solve on load. Whichever runs first fills the ref exactly once.
  const solveCaptchaImage = () => {
    const img = captchaImgRef.current;
    if (!captchaData?.captchaImage || !img) return;
    if (!img.complete || img.naturalWidth === 0) return;
    if (solvingJobRef.current) solvingJobRef.current.cancelled = true;
    const job = { cancelled: false };
    solvingJobRef.current = job;
    setIsSolvingCaptcha(true);

    import('../../utils/captchaSolver')
      .then(({ autoSolveCaptcha }) => autoSolveCaptcha(img))
      .then((solved) => {
        if (job.cancelled || !solved) return;
        captchaInputRef.current = solved;
        setCaptchaInput(solved);
      })
      .catch((e) => {
        if (!job.cancelled)
          console.warn('[VtopLoginCard] CAPTCHA auto-solve failed:', e);
      })
      .finally(() => {
        if (!job.cancelled) setIsSolvingCaptcha(false);
      });
  };

  type DisplayField = 'username' | 'password' | 'captcha';

  const displayFields = (fields: LoginField[]): DisplayField[] =>
    fields.map((field) => (field === 'general' ? 'password' : field));

  const wiggleField = (field: DisplayField) => {
    const setter =
      field === 'username'
        ? setUsernameWiggle
        : field === 'password'
          ? setPasswordWiggle
          : setCaptchaWiggle;
    setter(true);
    setTimeout(() => setter(false), 400);
  };

  const clearErrors = () => {
    setErrorMessage('');
    setErrorFields([]);
  };

  const showError = (message: string, fields: LoginField[]) => {
    setErrorMessage(message);
    setErrorFields(fields);
    displayFields(fields).forEach(wiggleField);
  };

  const clearFieldError = (field: DisplayField) => {
    setErrorMessage('');
    setErrorFields((prev) => prev.filter((f) => f !== field));
  };

  const completeLogin = async (
    result: LoginResult,
    loginUser: string,
    loginPassword: string,
  ) => {
    clearErrors();
    try {
      await removeStorageKeys([LEGACY_REMEMBERED_USER_KEY]);
      if (savePassword) {
        await saveCredentials(campus, loginUser, loginPassword);
      } else {
        await clearSavedCredentials(campus);
      }
    } catch {}

    if (!syncAfterLogin) {
      const regNo =
        result.user?.registrationNumber || result.client!.registrationNumber;
      onLoginSuccess(
        {
          regNo,
          username: regNo,
          name: result.user?.name || result.client!.studentName || regNo,
          lastActive: Date.now(),
          campus: result.client!.campus,
        },
        result.client!,
      );
      return;
    }

    setSyncProgress({
      step: 'Authenticating session...',
      progressPercent: 10,
    });
    const syncResult = await syncStudentData(result.client!, (progress) => {
      setSyncProgress(progress);
    });
    onLoginSuccess(syncResult.user, result.client!);
  };

  const isFieldError = (field: DisplayField) => errorFields.includes(field);
  const firstErrorField = displayFields(errorFields)[0] ?? null;
  const fieldErrorMessage = (field: DisplayField) =>
    errorMessage && firstErrorField === field ? errorMessage : '';

  // Fetch initial session & captcha
  const fetchInitialCaptcha = async (targetCampus: VtopCampus) => {
    const seq = ++activeSeqRef.current;
    setLoadingCaptcha(true);

    try {
      const data = await loadRegularCaptcha(
        () => VtopClient.getCaptcha(targetCampus),
        {
          onRetry: (retry) =>
            showError(regularCaptchaRetryMessage(retry), ['captcha']),
          onExhausted: () => {
            showError(REGULAR_CAPTCHA_EXHAUSTED_MESSAGE, ['general']);
          },
        },
      );
      if (!data || seq !== activeSeqRef.current) return;
      setCaptchaData(data);
      setCaptchaInput('');
      captchaInputRef.current = '';
    } catch (err: any) {
      if (seq !== activeSeqRef.current) return;
      console.error('[VtopLoginCard] Failed to fetch captcha:', err);
      showError(
        err?.message || 'Failed to load CAPTCHA from VTOP. Please retry.',
        ['general'],
      );
    } finally {
      if (seq === activeSeqRef.current) {
        setLoadingCaptcha(false);
      }
    }
  };

  // Refresh captcha for the existing session (does not reset session tokens).
  // Internal retries pass force so the submitting form can refresh too.
  const handleRefreshCaptcha = async (
    force = false,
  ): Promise<{ data: CaptchaData; answer: string } | null> => {
    if (!force && (loadingCaptcha || isSubmitting)) return null;

    if (captchaData?.jsessionid) {
      const seq = ++activeSeqRef.current;
      setLoadingCaptcha(true);

      try {
        const refreshed = await VtopClient.refreshCaptcha(
          campus,
          captchaData.jsessionid,
          captchaData.serverId,
          captchaData.csrf,
        );
        if (seq !== activeSeqRef.current) return null;
        const newData: CaptchaData = {
          captchaImage: refreshed.captchaImage,
          csrf: refreshed.csrf,
          jsessionid: refreshed.jsessionid,
          serverId: refreshed.serverId,
        };
        const answer = await awaitSolvedCaptcha(newData);
        return { data: newData, answer };
      } catch (e) {
        // Fallback to full initial handshake if session expired
        fetchInitialCaptcha(campus);
        return null;
      } finally {
        if (seq === activeSeqRef.current) {
          setLoadingCaptcha(false);
        }
      }
    } else {
      fetchInitialCaptcha(campus);
      return null;
    }
  };

  // Only run once on mount or when campus pill changes
  useEffect(() => {
    fetchInitialCaptcha(campus);
  }, [campus]);

  // Restore saved credentials for this campus from extension-isolated storage.
  useEffect(() => {
    let cancelled = false;
    loadSavedCredentials(campus)
      .then((saved) => {
        if (cancelled) return;
        if (saved) {
          setUsername(saved.username);
          setPassword(saved.password);
          setSavePassword(true);
        } else {
          setSavePassword(false);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [campus]);

  // Auto-solve the CAPTCHA, as the old enhanceLegacyLogin poll did. Re-runs on
  // every new image — VTOP rotates the CAPTCHA after each attempt — so a failed
  // login still lands with a freshly solved field.
  useEffect(() => {
    solveCaptchaImage();
    return () => {
      if (solvingJobRef.current) solvingJobRef.current.cancelled = true;
    };
  }, [captchaData?.captchaImage]);

  const handleCampusChange = (newCampus: VtopCampus) => {
    if (newCampus === campus || isSubmitting) return;
    setCampus(newCampus);
    setCaptchaData(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const validationError = validateLogin({
      username,
      password,
      captcha: captchaData ? captchaInput : null,
    });
    if (validationError) {
      showError(validationError.message, [validationError.field]);
      return;
    }

    setIsSubmitting(true);
    clearErrors();
    setSyncProgress(null);

    const trimmedUser = normalizeUsername(username);
    const trimmedPass = password;

    const MAX_CAPTCHA_RETRIES = 2;
    let captchaRetries = 0;
    // validateLogin rejects a blank captcha, which covers a missing session.
    let activeCaptcha: CaptchaData = captchaData!;
    let needsFreshCaptcha = false;

    const attemptLogin = async (answer: string): Promise<void> => {
      try {
        const result = await loadRegularCaptcha(
          async () => {
            let postAnswer = answer;
            if (needsFreshCaptcha) {
              // A reCAPTCHA signal means the current image is unusable: take a
              // fresh full handshake and wait for its regular CAPTCHA instead.
              activeCaptcha = await VtopClient.getCaptcha(campus);
              postAnswer = await awaitSolvedCaptcha(activeCaptcha);
              needsFreshCaptcha = false;
            }
            const attempt = await VtopClient.login({
              campus,
              username: trimmedUser,
              password: trimmedPass,
              captcha: postAnswer,
              csrf: activeCaptcha.csrf,
              jsessionid: activeCaptcha.jsessionid,
              serverId: activeCaptcha.serverId,
            });
            if (attempt.message === RECAPTCHA_REQUIRED) {
              needsFreshCaptcha = true;
              throw new RecaptchaRequiredError();
            }
            return attempt;
          },
          {
            onRetry: (retry) =>
              showError(regularCaptchaRetryMessage(retry), ['captcha']),
            onExhausted: () => {
              showError(REGULAR_CAPTCHA_EXHAUSTED_MESSAGE, ['general']);
              setIsSubmitting(false);
            },
          },
        );
        if (!result) return;

        if (result.requiresOtp && result.otpContext) {
          setOtpContext(result.otpContext);
          setOtpCode('');
          clearErrors();
          setIsSubmitting(false);
          return;
        }

        const isCaptchaError = /captcha/i.test(result.message || '');

        if (!result.success || !result.client) {
          // Auto-retry up to 2 times on an invalid captcha.
          if (isCaptchaError && captchaRetries < MAX_CAPTCHA_RETRIES) {
            captchaRetries += 1;
            showError(
              `Invalid CAPTCHA. Retrying (${captchaRetries}/${MAX_CAPTCHA_RETRIES})...`,
              ['captcha'],
            );
            const refreshed = await handleRefreshCaptcha(true);
            if (refreshed) {
              activeCaptcha = refreshed.data;
              // handleRefreshCaptcha cleared the old answer and waited for the
              // solver, so POST the newly produced one, not the initial input.
              return attemptLogin(refreshed.answer);
            }
          }

          showError(
            result.message || 'Invalid credentials or CAPTCHA mismatch',
            routeServerError(result.message),
          );
          setIsSubmitting(false);
          handleRefreshCaptcha();
          return;
        }

        await completeLogin(result, trimmedUser, trimmedPass);
      } catch (err: any) {
        console.error('[VtopLoginCard] Login error:', err);
        showError(
          err?.message || 'Login failed. Check your network connection.',
          ['general'],
        );
        setIsSubmitting(false);
        handleRefreshCaptcha();
      }
    };

    await attemptLogin(
      normalizeCaptcha(captchaInputRef.current) ||
        normalizeCaptcha(captchaInput),
    );
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpContext) return;
    if (!/^\d{6}$/.test(otpCode.trim())) {
      showError('Enter the 6-digit code sent to your email.', ['general']);
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await VtopClient.submitLoginOtp({
        ...otpContext,
        otp: otpCode,
      });
      if (!result.success || !result.client) {
        showError(result.message || 'Verification failed.', ['general']);
        setIsSubmitting(false);
        return;
      }
      setOtpContext(null);
      setOtpCode('');
      await completeLogin(result, otpContext.username, password);
    } catch (err: any) {
      showError(err?.message || 'Verification failed.', ['general']);
      setIsSubmitting(false);
    }
  };

  const isRecaptchaError = /recaptcha/i.test(errorMessage);
  const showCaptchaSection =
    Boolean(captchaData?.captchaImage) &&
    !isRecaptchaError &&
    (captchaInput.length < 6 || isFieldError('captcha'));

  return (
    <div id="loginBox" className="w-full max-w-md mx-auto select-none">
      {/* Card Header matching login-theme.css */}
      <div className="card-header loginBoxBorder mb-2 text-left">
        <h4
          style={{
            fontFamily: "'Google Sans Flex', system-ui, sans-serif",
            fontVariationSettings: isTitleHovered
              ? '"wdth" 151, "wght" 1, "GRAD" 100, "ROND" 100, "slnt" -10'
              : '"wdth" 151, "wght" 800, "GRAD" 100, "ROND" 100, "slnt" -10',
            transition:
              'font-variation-settings 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
            cursor: 'default',
          }}
          onMouseEnter={() => setIsTitleHovered(true)}
          onMouseLeave={() => setIsTitleHovered(false)}
        >
          {title}
        </h4>
        {subtitle ? <p id="retop-welcome-text">{subtitle}</p> : null}
      </div>

      {otpContext ? (
        <form onSubmit={handleOtpSubmit} className="space-y-4">
          <MtrlTextField
            type="text"
            variant="outlined"
            label="Verification code"
            inputMode="numeric"
            autocomplete="one-time-code"
            maxLength={6}
            autoFocus
            disabled={isSubmitting}
            error={Boolean(errorMessage)}
            supportingText={errorMessage}
            value={otpCode}
            onChange={(val) => {
              setOtpCode(val.replace(/\D/g, '').slice(0, 6));
              clearErrors();
            }}
          />
          <MtrlButton
            type="submit"
            variant="filled"
            size="m"
            shape="round"
            fullWidth
            loading={isSubmitting}
            disabled={isSubmitting || otpCode.length !== 6}
            text={isSubmitting ? 'Verifying...' : 'Verify code'}
          />
          <div className="flex justify-center">
            <MtrlButton
              type="button"
              variant="text"
              size="s"
              disabled={isSubmitting}
              text="Back to sign in"
              onClick={() => {
                setOtpContext(null);
                setOtpCode('');
                clearErrors();
                handleRefreshCaptcha();
              }}
            />
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Standalone M3 Expressive outlined text fields */}
          <div className={usernameWiggle ? 'retop-wiggle' : ''}>
            <MtrlTextField
              id="username"
              type="text"
              variant="outlined"
              label="Username"
              disabled={isSubmitting}
              autoCapitalize="characters"
              autocomplete="username"
              spellCheck={false}
              autoCorrect="off"
              enterKeyHint="next"
              error={isFieldError('username')}
              supportingText={fieldErrorMessage('username')}
              value={username}
              onChange={(val) => {
                setUsername(normalizeUsername(val));
                clearFieldError('username');
              }}
            />
          </div>

          <div className={passwordWiggle ? 'retop-wiggle' : ''}>
            <MtrlTextField
              id="password"
              type={showPassword ? 'text' : 'password'}
              variant="outlined"
              label="Password"
              disabled={isSubmitting}
              autocomplete="current-password"
              spellCheck={false}
              autoCorrect="off"
              enterKeyHint="done"
              trailingIcon={showPassword ? 'visibility_off' : 'visibility'}
              trailingIconLabel={
                showPassword ? 'Hide password' : 'Show password'
              }
              onTrailingClick={() => setShowPassword((s) => !s)}
              error={
                isFieldError('password') ||
                Boolean(fieldErrorMessage('password'))
              }
              supportingText={fieldErrorMessage('password')}
              value={password}
              onChange={(val) => {
                setPassword(val);
                clearFieldError('password');
              }}
            />
          </div>

          {/* Save password */}
          <div className="flex items-center gap-2 select-none w-fit">
            <MtrlCheckbox
              label="Save password"
              checked={savePassword}
              disabled={isSubmitting}
              onChange={(checked) => {
                setSavePassword(checked);
                if (!checked) {
                  clearSavedCredentials(campus).catch(() => {});
                  removeStorageKeys([LEGACY_REMEMBERED_USER_KEY]).catch(
                    () => {},
                  );
                }
              }}
            />
          </div>

          {/* CAPTCHA Row */}
          <div
            id="retop-captcha-container"
            aria-hidden={!showCaptchaSection}
            className={`${captchaWiggle ? 'retop-wiggle' : ''} transition-all duration-300 ease-in-out overflow-hidden ${showCaptchaSection ? 'max-h-40 opacity-100' : 'retop-captcha-hidden max-h-0 opacity-0'}`}
          >
            <div id="captchaBlock" className="flex items-center gap-2 shrink-0">
              {captchaData?.captchaImage ? (
                <img
                  id="captchaImage"
                  ref={captchaImgRef}
                  src={captchaData.captchaImage}
                  alt="Captcha"
                  onLoad={solveCaptchaImage}
                />
              ) : (
                <div
                  className="h-12 w-28 rounded-xl bg-(--mtrl-sys-color-surface-container-highest) flex items-center justify-center"
                  style={{ height: '48px' }}
                >
                  {loadingCaptcha ? (
                    <MtrlLoadingIndicator
                      size={32}
                      ariaLabel="Loading captcha"
                    />
                  ) : (
                    <span className="text-xs text-(--mtrl-sys-color-on-surface-variant) font-medium">
                      No captcha
                    </span>
                  )}
                </div>
              )}
              <MtrlIconButton
                id="captchaRefresh"
                variant="tonal"
                size="s"
                icon="refresh"
                ariaLabel="Refresh captcha"
                title="Refresh captcha"
                disabled={loadingCaptcha || isSubmitting || isSolvingCaptcha}
                onClick={() => handleRefreshCaptcha()}
              />
            </div>

            <div className="flex-1 min-w-0">
              <MtrlTextField
                id="captchaStr"
                type="text"
                variant="outlined"
                label="Captcha"
                disabled={isSubmitting}
                maxLength={6}
                autocomplete="off"
                spellCheck={false}
                autoCorrect="off"
                error={isFieldError('captcha')}
                supportingText={fieldErrorMessage('captcha')}
                value={captchaInput}
                onChange={(val) => {
                  const next = normalizeCaptcha(val);
                  captchaInputRef.current = next;
                  setCaptchaInput(next);
                  clearFieldError('captcha');
                }}
              />
            </div>
          </div>

          {/* Captcha loading / auto-solve status slot (M3 Expressive Loading Indicator) */}
          <div className="min-h-8 flex items-center gap-2" aria-live="polite">
            {(loadingCaptcha || isSolvingCaptcha) && !isSubmitting && (
              <>
                <MtrlLoadingIndicator
                  size={24}
                  ariaLabel={
                    loadingCaptcha ? 'Loading captcha' : 'Solving captcha'
                  }
                />
                <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                  {loadingCaptcha ? 'Loading captcha...' : 'Solving captcha...'}
                </span>
              </>
            )}
          </div>

          {/* Sync Progress Indicator (M3 Expressive wavy determinate progress) */}
          {syncProgress && (
            <div className="mtrl-card mtrl-card--filled p-4 space-y-2.5 text-left rounded-[16px]">
              <div className="flex items-center justify-between gap-2 text-xs font-medium">
                <span className="text-(--mtrl-sys-color-on-surface) flex items-center gap-2">
                  <MtrlLoadingIndicator
                    size={24}
                    ariaLabel={syncProgress.step}
                  />
                  {syncProgress.step}
                </span>
                <span className="text-(--mtrl-sys-color-primary) font-semibold tabular-nums">
                  {syncProgress.progressPercent}%
                </span>
              </div>
              <MtrlProgress
                variant="linear"
                shape="wavy"
                value={syncProgress.progressPercent}
                showStopIndicator
                ariaLabel={syncProgress.step}
              />
            </div>
          )}

          {/* Primary M3 Expressive filled pill button with shape morph & progress */}
          <div className="pt-1">
            <MtrlButton
              type="submit"
              variant="filled"
              size="m"
              shape="round"
              fullWidth
              loading={isSubmitting}
              disabled={isSubmitting}
              text={
                isSubmitting
                  ? syncProgress
                    ? 'Synchronizing...'
                    : 'Signing in...'
                  : 'Log in'
              }
            />
          </div>

          {onCancel && (
            <div className="flex justify-center pt-1">
              <MtrlButton
                type="button"
                variant="text"
                size="s"
                disabled={isSubmitting}
                text="Cancel"
                onClick={onCancel}
              />
            </div>
          )}
        </form>
      )}
    </div>
  );
};
