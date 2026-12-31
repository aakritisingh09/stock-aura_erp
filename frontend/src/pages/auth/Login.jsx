
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Boxes, Eye, EyeOff, LockKeyhole, UserRound, LoaderCircle
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError("");
    setSubmitting(true);

    const result = await login(identifier, password);

    setSubmitting(false);

    if (!result.success) {
      setError(result.message);
      return;
    }

    navigate("/dashboard", { replace: true });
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
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {error && <div className="sa-auth-error">{error}</div>}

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

        <p className="sa-auth-footer">
          {new Date().getFullYear()} STOCK-AURA. All rights reserved.
        </p>
      </div>
    </div>
  );
}
