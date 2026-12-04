import { useEffect, useId, useState } from 'react';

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
  const [mailing, setMailing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api('/account/certificate-mailing', { signal: controller.signal })
      .then(result => {
        if (!controller.signal.aborted) setMailing(result);
      })
      .catch(failure => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [api]);

  const saved = Boolean(mailing?.address);
  const mailedAt = mailing?.mailedAt;
  const removeLabel = mailedAt ? 'Remove saved address' : 'Remove mailing request';

  async function request(method = 'GET') {
    if (method === 'DELETE' && !window.confirm(mailedAt
      ? 'Remove your saved mailing address and mailing status?'
      : 'Cancel your printed certificate request and remove the mailing address?')) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/account/certificate-mailing', {
        method,
        ...(method === 'PUT' ? { body: JSON.stringify(address) } : {}),
      });
      setMailing(result);
      setAddress(null);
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
    {mailing && <p role="status">
      {mailedAt ? 'Marked mailed on ' + new Date(mailedAt).toLocaleDateString() + '.' :
        saved ? 'Mailing request pending.' : 'No mailing request on file.'}
    </p>}
    {address ? <form onSubmit={event => { event.preventDefault(); request('PUT'); }}>
      <fieldset disabled={busy}>
        {mailedAt && <p>Saving a different address starts a new mailing request.</p>}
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
          <button className="outline" type="button" onClick={() => setAddress(null)}>Cancel</button>
        </div>
      </fieldset>
    </form> : <div className="actions">
      {mailing && <button className="outline" type="button" disabled={busy} onClick={() => {
        setNotice('');
        setError('');
        setAddress(mailing.address ?? { recipient: name });
      }}>{saved ? 'Edit mailing address' : 'Enter mailing address'}</button>}
      {saved && <button className="outline" type="button" disabled={busy} onClick={() => request('DELETE')}>
        {removeLabel}
      </button>}
      {(saved || error) && <button className="outline" type="button" disabled={busy} onClick={() => request()}>
        Refresh mailing status
      </button>}
    </div>}
    {!mailing && !error && <p role="status">Loading mailing status…</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}

export function CertificateMailingQueue({ api }) {
  const [requests, setRequests] = useState(null);
  const [counts, setCounts] = useState(null);
  const [next, setNext] = useState(null);
  const [status, setStatus] = useState('pending');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load(target, { after, term = search } = {}) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const query = new URLSearchParams({ status: target });
      if (after) query.set('after', after);
      if (term) query.set('search', term);
      const result = await api('/instructor/certificate-mailing?' + query);
      setRequests(current => after ? [...current, ...result.requests] : result.requests);
      setCounts(result.counts);
      setNext(result.next);
      setStatus(target);
      setSearch(term);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateMailingStatus(student, label) {
    const returningToPending = status === 'mailed';
    const question = returningToPending
      ? 'Return this certificate request to Pending? The graduate will see it as pending.'
      : 'Has this certificate been mailed to the following address?\n\n' + label +
        '\n\nThe graduate will see the mailing date.';
    if (!window.confirm(question)) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const path = '/instructor/certificate-mailing/' + student._id;
      await api(returningToPending ? path + '/return-to-pending' : path, {
        method: 'PATCH',
        body: JSON.stringify({ version: student.certificateMailingVersion ?? null }),
      });
      setRequests(current => current.filter(item => item._id !== student._id));
      setCounts(current => current && ({
        pending: current.pending + (returningToPending ? 1 : -1),
        mailed: current.mailed + (returningToPending ? -1 : 1),
      }));
      setNotice(returningToPending ? 'Mailing request returned to pending for ' + student.name + '.' :
        'Certificate marked mailed for ' + student.name + '.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyMailingAddress(label) {
    setError('');
    setNotice('');
    try {
      await navigator.clipboard.writeText(label);
      setNotice('Mailing address copied.');
    } catch {
      setError('Clipboard access is unavailable. Select the address and copy it manually.');
    }
  }

  return <section className="panel certificate-mailing" aria-labelledby="certificate-mailing-heading">
    <h3 id="certificate-mailing-heading">Certificate mailing requests</h3>
    <button className="outline" type="button" disabled={busy} onClick={() => load(status)}>
      {requests ? 'Refresh mailing requests' : 'View mailing requests'}
    </button>
    {requests && <div className="actions">
      <button className="outline" type="button" aria-pressed={status === 'pending'} disabled={busy}
        onClick={() => load('pending')}>Pending{counts && ' (' + counts.pending + ')'}</button>
      <button className="outline" type="button" aria-pressed={status === 'mailed'} disabled={busy}
        onClick={() => load('mailed')}>Mailed{counts && ' (' + counts.mailed + ')'}</button>
    </div>}
    {requests && <form role="search" aria-label="Certificate mailing requests" onSubmit={event => {
      event.preventDefault();
      load(status, { term: searchInput.trim() });
    }}>
      <label>Student name, email, or mailing recipient
        <input type="search" maxLength={100} value={searchInput} disabled={busy}
          onChange={event => setSearchInput(event.target.value)}/>
      </label>
      <div className="actions">
        <button type="submit" disabled={busy}>Search requests</button>
        {search && <button className="outline" type="button" disabled={busy} onClick={() => {
          setSearchInput('');
          load(status, { term: '' });
        }}>Clear search</button>}
      </div>
    </form>}
    {busy && <p role="status">Loading mailing requests…</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {requests?.length === 0 && <p role="status">{search ? 'No requests match your search in this tab.' :
      status === 'pending' ? 'No pending mailing requests.' : 'No certificates marked mailed.'}</p>}
    {requests?.length > 0 && <ul className="certificate-address-list">
      {requests.map(student => {
        const { recipient, line1, line2, city, region, postalCode, country } = student.certificateMailingAddress;
        const locality = [[city, region].filter(Boolean).join(', '), postalCode].filter(Boolean).join(' ');
        const label = [recipient, line1, line2, locality, country].filter(Boolean).join('\n');
        return <li key={student._id}>
          <strong>{student.name}</strong> <span className="mini">{student.email}</span>
          <address>{label}</address>
          {status === 'pending' ? <div className="actions">
            <button className="outline" type="button" disabled={busy} onClick={() => copyMailingAddress(label)}>
              Copy for mailing label
            </button>
            <button className="outline" type="button" disabled={busy}
              onClick={() => updateMailingStatus(student, label)}>Mark mailed</button>
          </div> :
            <>
              <p className="mini">Marked mailed on {new Date(student.certificateMailedAt).toLocaleDateString()}.</p>
              <button className="outline" type="button" disabled={busy}
                onClick={() => updateMailingStatus(student, label)}>Return to Pending</button>
            </>}
        </li>;
      })}
    </ul>}
    {next && <button className="outline" type="button" disabled={busy}
      onClick={() => load(status, { after: next })}>Load more requests</button>}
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
