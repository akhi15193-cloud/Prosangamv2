import React, { useState } from 'react';
import { sendConnection } from '../services/connections';
import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { friendlyMessage } from '../utils/errors';

export default function ProjectCard({ p, candidateId, targetId, user }) {
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);

  const handleConnect = async (fromId, toId, note) => {
    try {
      setConnecting(true);
      const res = await sendConnection({ fromId, toId, note });
      if (res.ok) {
        setConnected(true);
        notifySuccess('Connection request sent');
      } else {
        const msg = friendlyMessage(res.status, res.message);
        if (res.status === 409) {
          setConnected(true);
          notifyInfo('Request already sent');
        } else if (res.status === 401) {
          notifyError('Please log in to continue');
        } else {
          notifyError(msg);
        }
      }
    } catch (e) {
      notifyError('Failed to send request');
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="project-card p-4 border rounded-xl shadow-sm bg-white dark:bg-zinc-900">
      <h3 className="font-semibold text-lg mb-2">{p.title}</h3>
      <p className="text-sm opacity-80 mb-4">{p.description}</p>
      <button
        onClick={() => handleConnect(candidateId || user?._id, p?.ownerId || targetId)}
        disabled={connecting || connected}
        className={(connecting || connected) ? 'btn btn-disabled' : 'btn btn-primary'}
      >
        {connected ? 'Request sent' : (connecting ? 'Sending...' : 'Connect')}
      </button>
    </div>
  );
}
