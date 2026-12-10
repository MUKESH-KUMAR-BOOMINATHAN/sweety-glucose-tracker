// One labelled input with its error message underneath. Used by every form in the app,
// so labels, error styling and accessibility are written once.
// Pass as="select" (with <option> children) to get a dropdown instead of a text input.
export default function FormField({ id, label, error, hint, as: Control = 'input', children, ...controlProps }) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <Control
        id={id}
        name={id}
        // Lets screen readers know the field is invalid and which text explains why.
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={[error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined}
        {...controlProps}
      >
        {children}
      </Control>
      {hint && !error && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
