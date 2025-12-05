import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { createSubscription, fetchSubscriptions } from '../services/subscriptions';

/**
 * Payment page
 *
 * This page simulates a payment gateway checkout. It reads the selected
 * subscription plan name and price from the URL query parameters and
 * displays them to the user along with a mock payment button. Upon
 * clicking Pay Now, it creates the subscription on the backend and
 * redirects back to the subscription page with a success message.
 */
export default function Payment() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [plan, setPlan] = useState('');
  const [price, setPrice] = useState(0);

  useEffect(() => {
    const p = params.get('plan') || '';
    const pr = params.get('price');
    setPlan(p);
    setPrice(pr ? parseFloat(pr) : 0);
  }, [params]);

  const handlePay = async () => {
    if (!user?.email) {
      setError('You must be logged in to complete payment.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      // Construct a minimal payload. In a real integration, the backend
      // would verify the payment before creating the subscription. Here
      // we simply create the subscription immediately.
      const payload = {
        email: user.email,
        plan,
        price: price,
        features: [],
        durationMonths: 1,
      };
      await createSubscription(payload);
      // Optionally refresh user subscriptions
      await fetchSubscriptions({ email: user.email });
      // Redirect back with a success query param
      navigate('/subscription?success=1');
    } catch (err) {
      console.error('Payment failed', err);
      setError('Payment failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container py-10 space-y-6">
      <h1 className="text-2xl md:text-3xl font-bold">Checkout</h1>
      <p className="opacity-70 max-w-prose">
        You have selected the <strong>{plan}</strong> plan. Please review the total and click
        Pay Now to complete your purchase.
      </p>
      <div className="p-4 border rounded bg-white dark:bg-zinc-900 max-w-sm">
        <div className="flex justify-between mb-2">
          <span className="font-medium">Plan</span>
          <span>{plan}</span>
        </div>
        <div className="flex justify-between mb-2">
          <span className="font-medium">Price</span>
          <span>{price === 0 ? 'Free' : `₹${price}`}</span>
        </div>
        <button
          className="btn btn-primary w-full mt-4"
          onClick={handlePay}
          disabled={loading}
        >
          {loading ? 'Processing…' : 'Pay Now'}
        </button>
        {error && <p className="text-red-600 mt-2 text-sm">{error}</p>}
      </div>
    </div>
  );
}