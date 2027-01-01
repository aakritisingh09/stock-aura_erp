import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Boxes, Mail, ShieldCheck, LockKeyhole, LoaderCircle,
  Eye, EyeOff, ArrowLeft, CheckCircle2
} from "lucide-react";
import "./CompleteRegistration.css";

const API_BASE = `${(import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "")}/api/v1`;

async function registrationRequest(path, payload) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || "Registration request failed.");
  }
  return data;
}

export default function CompleteRegistration() {
  const [searchParams] = useSearchParams();
  const token = useMemo(() => searchParams.get("token") || "", [searchParams]);

  const [otp, setOtp] = useState("");
  const [verified, setVerified] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [complete, setComplete] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    if (!token) {
      setCheckingStatus(false);
      return () => { active = false; };
    }

    registrationRequest("/auth/registrations/status", { token })
      .then(data => {
        if (!active) return;
        setVerified(Boolean(data.is_verified));
        if (data.is_verified) {
          setMessage("Your email is already verified. You can create your password.");
        }
      })
      .catch(err => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });

    return () => { active = false; };
  }, [token]);

  const verifyEmail = async e => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!/^[0-9]{6}$/.test(otp)) {
      setError("Enter the six-digit verification code.");
      return;
    }

    setBusy(true);
    try {
      const data = await registrationRequest(
        "/auth/registrations/verify-otp",
        { token, otp }
      );
      setVerified(Boolean(data.is_verified));
      setMessage(data.message || "Email verified. You can now create your password.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setError("");
    setMessage("");
    setResending(true);
    try {
      const data = await registrationRequest(
        "/auth/registrations/resend-otp",
        { token }
      );
      setMessage(data.message || "A new verification code has been sent.");
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  };

  const finishRegistration = async e => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (password.length < 12 || password.length > 128) {
      setError("Password must contain between 12 and 128 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const data = await registrationRequest(
        "/auth/registrations/complete",
        { token, password }
      );
      setLoginId(data.login_id || "");
      setEmail(data.email || "");
      setComplete(true);
      setMessage(data.message || "Your STOCK-AURA account has been created.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="sa-auth-page">
      <div className="sa-auth-decoration sa-auth-decoration-one" />
      <div className="sa-auth-decoration sa-auth-decoration-two" />

      <section className="sa-auth-card sa-registration-card">
        <div className="sa-auth-logo">
          <div className="sa-logo-icon"><Boxes size={27} /></div>
          <div>
            <h2>STOCK-AURA</h2>
            <p>Smart Inventory. Smarter Business.</p>
          </div>
        </div>

        {complete ? (
          <>
            <div className="sa-auth-heading">
              <span>REGISTRATION COMPLETE</span>
              <h1>Account activated</h1>
              <p>Your email is verified and your STOCK-AURA account has been created.</p>
            </div>
            <div className="sa-registration-success">
              <CheckCircle2 size={24} />
              <div>
                <strong>You're ready to sign in.</strong>
                {email && <p>Email: {email}</p>}
                {loginId && <p>Login ID: <strong>{loginId}</strong></p>}
              </div>
            </div>
            <Link className="sa-login-button sa-registration-link" to="/login">
              Continue to Sign In
            </Link>
          </>
        ) : !token ? (
          <>
            <div className="sa-auth-heading">
              <span>REGISTRATION LINK</span>
              <h1>Invalid registration link</h1>
              <p>The link is missing its registration token. Open the complete link from your registration email.</p>
            </div>
            <Link className="sa-bootstrap-back" to="/login">
              <ArrowLeft size={16} /> Back to Sign In
            </Link>
          </>
        ) : (
          <>
            <div className="sa-auth-heading">
              <span>SECURE ACCOUNT REGISTRATION</span>
              <h1>{checkingStatus ? "Checking registration..." : verified ? "Create your password" : "Verify your email"}</h1>
              <p>
                {checkingStatus
                  ? "Please wait while we securely check your registration status."
                  : verified
                    ? "Your email has been verified. Choose a strong password to activate your account."
                    : "Enter the six-digit code sent to your registered email address."}
              </p>
            </div>

            {checkingStatus ? (
              <div className="sa-auth-success">
                <LoaderCircle size={18} /> Checking your registration...
              </div>
            ) : !verified ? (
              <form onSubmit={verifyEmail}>
                <label>Six-digit verification code</label>
                <div className="sa-input-wrap">
                  <Mail size={18} />
                  <input
                    type="text"
                    value={otp}
                    onChange={e => setOtp(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                    placeholder="Enter OTP"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                  />
                </div>

                {error && <div className="sa-auth-error">{error}</div>}
                {message && <div className="sa-auth-success">{message}</div>}

                <button className="sa-login-button" type="submit" disabled={busy || otp.length !== 6}>
                  {busy ? <><LoaderCircle size={18} /> Verifying...</> : <><ShieldCheck size={18} /> Verify Email</>}
                </button>
                <button className="sa-bootstrap-back" type="button" onClick={resendCode} disabled={resending}>
                  {resending ? "Sending..." : "Resend verification code"}
                </button>
              </form>
            ) : (
              <form onSubmit={finishRegistration}>
                <label>Create password</label>
                <div className="sa-input-wrap">
                  <LockKeyhole size={18} />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="At least 12 characters"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    required
                  />
                  <button type="button" className="sa-password-toggle"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}>
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                <label>Confirm password</label>
                <div className="sa-input-wrap">
                  <LockKeyhole size={18} />
                  <input
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    required
                  />
                  <button type="button" className="sa-password-toggle"
                    onClick={() => setShowConfirm(v => !v)}
                    aria-label={showConfirm ? "Hide password" : "Show password"}>
                    {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                {error && <div className="sa-auth-error">{error}</div>}
                {message && <div className="sa-auth-success">{message}</div>}

                <button className="sa-login-button" type="submit" disabled={busy}>
                  {busy ? <><LoaderCircle size={18} /> Creating account...</> : "Create Account"}
                </button>
              </form>
            )}
          </>
        )}

        {!complete && (
          <Link className="sa-bootstrap-back" to="/login">
            <ArrowLeft size={16} /> Back to Sign In
          </Link>
        )}
      </section>
    </main>
  );
}
