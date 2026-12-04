import { useId, useState } from 'react';

const fields = [
  ['recipient', 'Recipient name', 'shipping name', 100, true],
  ['line1', 'Street address or PO box', 'shipping address-line1', 150, true],
  ['line2', 'Apartment, suite, or unit (optional)', 'shipping address-line2', 150, false],
  ['city', 'City or town', 'shipping address-level2', 100, true],
  ['region', 'State, province, or region (if applicable)', 'shipping address-level1', 100, false],
  ['postalCode', 'ZIP or postal code (if applicable)', 'shipping postal-code', 30, false],
  ['country', 'Country', 'shipping country-name', 100, true],
];

export function CertificateMailingForm({ api, name }) {
  const id = useId();
  const [address, setAddress] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function request(method = 'GET') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/account/certificate-mailing', {
        method,
        ...(method === 'PUT' ? { body: JSON.stringify(address) } : {}),
      });
      setAddress(result.address ?? { recipient: name });
      setSaved(Boolean(result.address));
      if (method === 'PUT') setNotice('Mailing address saved.');
      if (method === 'DELETE') setNotice('Mailing request removed.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="panel certificate-mailing">
    <h4>Request a printed certificate</h4>
    <p>Optional. Your instructor uses this address to mail your certificate.</p>
    {address ? <form onSubmit={event => { event.preventDefault(); request('PUT'); }}>
      <fieldset disabled={busy}>
        {fields.map(([key, label, autoComplete, maxLength, required]) => <label key={key} htmlFor={id + key}>
          {label}
          <input id={id + key} required={required} maxLength={maxLength} autoComplete={autoComplete}
            value={address[key] ?? ''} onChange={event => {
              const value = event.target.value;
              setAddress(current => ({ ...current, [key]: value }));
            }}/>
        </label>)}
        <div className="actions">
          <button type="submit">{saved ? 'Update mailing address' : 'Save mailing address'}</button>
          {saved && <button className="outline" type="button" onClick={() => request('DELETE')}>Remove mailing request</button>}
        </div>
      </fieldset>
    </form> : <button className="outline" type="button" disabled={busy} onClick={() => request()}>
      {busy ? 'Loading…' : 'Enter mailing address'}
    </button>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}

export function CertificateMailingQueue({ api }) {
  const [requests, setRequests] = useState(null);
  const [next, setNext] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load(after) {
    setBusy(true);
    setError('');
    try {
      const result = await api('/instructor/certificate-mailing' + (after ? '?after=' + encodeURIComponent(after) : ''));
      setRequests(current => after ? [...current, ...result.requests] : result.requests);
      setNext(result.next);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel certificate-mailing" aria-labelledby="certificate-mailing-heading">
    <h3 id="certificate-mailing-heading">Certificate mailing requests</h3>
    <button className="outline" type="button" disabled={busy} onClick={() => load()}>
      {requests ? 'Refresh mailing requests' : 'View mailing requests'}
    </button>
    {busy && <p role="status">Loading mailing requests…</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {requests?.length === 0 && <p>No mailing requests yet.</p>}
    {requests?.length > 0 && <ul className="certificate-address-list">
      {requests.map(student => {
        const address = student.certificateMailingAddress;
        return <li key={student._id}>
          <strong>{student.name}</strong> <span className="mini">{student.email}</span>
          <address>{address.recipient}<br/>{address.line1}<br/>
            {address.line2 && <>{address.line2}<br/></>}
            {[address.city, address.region].filter(Boolean).join(', ')} {address.postalCode}<br/>
            {address.country}
          </address>
        </li>;
      })}
    </ul>}
    {next && <button className="outline" type="button" disabled={busy} onClick={() => load(next)}>Load more requests</button>}
  </section>;
}

export async function downloadCertificate(name, date) {
  const artwork = new Image();
  artwork.src = '/academy-certificate-template.png';
  await artwork.decode();
  const canvas = document.createElement('canvas');
  canvas.width = artwork.naturalWidth;
  canvas.height = artwork.naturalHeight;
  const { width, height } = canvas;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare your certificate.');
  context.drawImage(artwork, 0, 0);
  context.fillStyle = '#161008';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const nameWidth = width * 0.52;
  context.font = `italic ${width * 0.056}px Georgia, serif`;
  const nameSize = width * 0.056 * Math.min(1, nameWidth / Math.max(1, context.measureText(name).width));
  context.font = `italic ${nameSize}px Georgia, serif`;
  context.fillText(name, width * 0.5, height * 0.462, nameWidth);
  if (date) {
    context.font = `${width * 0.02}px Georgia, serif`;
    context.fillText(date.toLocaleDateString(), width * 0.77, height * 0.846);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not prepare your certificate.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'dice-jones-code-academy-certificate.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
