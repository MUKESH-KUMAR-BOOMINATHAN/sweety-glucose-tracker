import { useAuth } from '../context/AuthContext.jsx';

// Placeholder. The reading form, list, edit and delete arrive in Step 11.
export default function ReadingsPage() {
  const { user } = useAuth();

  return (
    <div>
      <h1>Readings</h1>
      <p className="muted">Hello, {user.name}. Adding, editing and deleting readings arrives in the next step.</p>
    </div>
  );
}
