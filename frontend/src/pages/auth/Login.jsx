import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Boxes, Eye, EyeOff, LockKeyhole, UserRound, LoaderCircle,
  UserPlus, Mail, ArrowLeft
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export default function Login() {
  const {
    login,
    getBootstrapStatus,
    bootstrapSuperAdmin
  } = useAuth();

  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [setupRequired, setSetupRequired] = useState(false);
  const [registerMode, setRegisterMode] = useState(false);
  const [fullName, setFullName] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [registerSubmitting, setRegisterSubmitting] = useState(false);
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let cancelled = false;

    const checkSetup = async () => {
      const result = await getBootstrapStatus();

      if (!cancelled && result.success) {
        setSetupRequired(result.setupRequired);
      }
    };

    checkSetup();

    return () => {
      cancelled = true;
    };
  }, [getBootstrapStatus]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError("");
    setSuccess("");
    setSubmitting(true);

    const result = await login(identifier, password);

    setSubmitting(false);

    if (!result.success) {
      setError(result.message);
      return;
    }

    navigate("/dashboard", { replace: true });
  };

  const handleRegistration = async (e) => {
    e.preventDefault();

    if (registerSubmitting) return;

    setError("");
    setSuccess("");

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registerEmail.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    if (registerPassword.length < 12) {
      setError("Password must contain at least 12 characters.");
      return;
    }

    if (registerPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setRegisterSubmitting(true);

    const result = await bootstrapSuperAdmin(
      fullName,
      registerEmail,
      registerPassword
    );

    setRegisterSubmitting(false);

    if (!result.success) {
      setError(result.message);
      return;
    }

    setIdentifier(registerEmail.trim().toLowerCase());
    setPassword("");
    setRegisterPassword("");
    setConfirmPassword("");
    setRegisterMode(false);
    setSetupRequired(false);
    setSuccess(result.message);
  };

  const openRegistration = () => {
    setError("");
    setSuccess("");
    setRegisterMode(true);
  };

  const returnToLogin = () => {
    setError("");
    setSuccess("");
    setRegisterMode(false);
  };

  return (
    <div className="sa-auth-page">
      <div className="sa-auth-decoration sa-auth-decoration-one" />
      <div className="sa-auth-decoration sa-auth-decoration-two" />

      <div className="sa-auth-card">
        <div className="sa-auth-logo">
          <div className="sa-logo-icon"><Boxes size={27} /></div>
          <div>
            <h2>STOCK-AURA</h2>
            <p>Smart Inventory. Smarter Business.</p>
          </div>
        </div>

        {registerMode ? (
          <>
            <div className="sa-auth-heading">
              <span>INITIAL SYSTEM SETUP</span>
              <h1>Create Super Admin</h1>
              <p>Register the first administrator for STOCK-AURA.</p>
            </div>

            <form onSubmit={handleRegistration}>
              <label>Full name</label>
              <div className="sa-input-wrap">
                <UserRound size={18} />
                <input
                  type="text"
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  autoComplete="name"
                  minLength={2}
                  maxLength={150}
                  required
                />
              </div>

              <label>Email address</label>
              <div className="sa-input-wrap">
                <Mail size={18} />
                <input
                  type="email"
                  placeholder="admin@example.com"
                  value={registerEmail}
                  onChange={e => setRegisterEmail(e.target.value)}
                  autoComplete="email"
                  maxLength={255}
                  required
                />
              </div>

              <label>Password</label>
              <div className="sa-input-wrap">
                <LockKeyhole size={18} />
                <input
                  type={showRegisterPassword ? "text" : "password"}
                  placeholder="Minimum 12 characters"
                  value={registerPassword}
                  onChange={e => setRegisterPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                />
                <button
                  type="button"
                  className="sa-password-toggle"
                  onClick={() => setShowRegisterPassword(!showRegisterPassword)}
                  aria-label={showRegisterPassword ? "Hide password" : "Show password"}
                >
                  {showRegisterPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              <label>Confirm password</label>
              <div className="sa-input-wrap">
                <LockKeyhole size={18} />
                <input
                  type="password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                />
              </div>

              {error && <div className="sa-auth-error">{error}</div>}

              <button
                type="submit"
                className="sa-login-button"
                disabled={registerSubmitting}
              >
                {registerSubmitting
                  ? <><LoaderCircle size={18} /> Creating account...</>
                  : <><UserPlus size={18} /> Create Super Admin</>}
              </button>
            </form>

            <button
              type="button"
              className="sa-bootstrap-back"
              onClick={returnToLogin}
            >
              <ArrowLeft size={16} /> Back to Sign In
            </button>
          </>
        ) : (
          <>
            <div className="sa-auth-heading">
              <span>WELCOME BACK</span>
              <h1>Sign in to your account</h1>
              <p>Use your email address or Sales Counter ID.</p>
            </div>

            <form onSubmit={handleSubmit}>
              <label>Email address or Counter ID</label>
              <div className="sa-input-wrap">
                <UserRound size={18} />
                <input
                  type="text"
                  placeholder="Email or SC-XXXXXXXX"
                  value={identifier}
                  onChange={e => setIdentifier(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>

              <label>Password</label>
              <div className="sa-input-wrap">
                <LockKeyhole size={18} />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="sa-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {error && <div className="sa-auth-error">{error}</div>}
              {success && <div className="sa-auth-success">{success}</div>}

              <button
                type="submit"
                className="sa-login-button"
                disabled={submitting}
              >
                {submitting
                  ? <><LoaderCircle size={18} /> Signing in...</>
                  : <>Sign In</>}
              </button>
            </form>

            {setupRequired && (
              <div className="sa-bootstrap-option">
                <p>Setting up STOCK-AURA for the first time?</p>
                <button
                  type="button"
                  onClick={openRegistration}
                  className="sa-bootstrap-button"
                >
                  <UserPlus size={17} /> Create First Super Admin
                </button>
              </div>
            )}
          </>
        )}

        <p className="sa-auth-footer">
          {new Date().getFullYear()} STOCK-AURA. All rights reserved.
        </p>
      </div>
    </div>
  );
}
