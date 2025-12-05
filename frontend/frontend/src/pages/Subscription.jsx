import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import { createSubscription, fetchSubscriptions } from '../services/subscriptions';
import { useNavigate } from 'react-router-dom';

/**
 * Subscription page
 *
 * This page presents subscription options for employers and job seekers. A free
 * tier is always available. When a user clicks Subscribe, a new subscription
 * record is created on the backend. We also display the current user's
 * existing subscriptions. Only logged-in users can subscribe.
 */
export default function Subscription() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [subs, setSubs] = useState([]);

  // Navigator for redirecting to payment page
  const navigate = useNavigate();

  // Define available plans. Each plan specifies a name, price, duration in months,
  // a description and a list of included features.
  // Available subscription plans. These plans implement a freemium model with
  // optional upgrades for employers, recruiters and candidates. The plans
  // include pay‑per‑post, talent pool access, featured listings and
  // advertising/affiliate packages. When adding new plans here be sure to
  // update any references in the backend admin dashboard (plan names are used
  // as keys in subscription stats).
  // Available subscription plans reflect the actual features currently offered by
  // the platform.  Plans are grouped into basic (free) access, employer
  // subscriptions, per‑post options, featured listings and advertising.  See
  // docs/admin/README.md for guidance when updating these definitions.
  // Define subscription plans. Each plan is targeted to a specific user role.
  const plans = [
    {
      name: 'Free',
      price: 0,
      duration: 1,
      target: 'candidate',
      description: 'Essential access: create and update your profile, browse jobs & candidates, and save opportunities.',
      features: [
        'Create and edit profile',
        'Search jobs & candidates',
        'Save up to 10 jobs or projects',
      ],
    },
    {
      name: 'Candidate Pro',
      price: 199,
      duration: 1,
      target: 'candidate',
      description: 'Unlock early job alerts, highlighted profile placement and unlimited saved opportunities.',
      features: [
        'Early access to new job listings',
        'Highlighted profile placement',
        'Unlimited saved jobs & projects',
      ],
    },
    {
      name: 'Recruiter Basic',
      price: 1499,
      duration: 1,
      target: 'recruiter',
      description: 'Post up to 10 jobs per month and access our candidate database with basic analytics.',
      features: [
        'Post up to 10 jobs per month',
        'Access candidate database (limited)',
        'Basic analytics dashboard',
      ],
    },
    {
      name: 'Recruiter Unlimited',
      price: 2999,
      duration: 1,
      target: 'recruiter',
      description: 'Unlimited job postings, full candidate database access and advanced analytics with charts.',
      features: [
        'Unlimited job postings',
        'Full candidate database access',
        'Advanced analytics & charts',
        'Priority support',
      ],
    },
    {
      name: 'Pay‑Per‑Post',
      price: 499,
      duration: 1,
      target: 'recruiter',
      description: 'Post a single job listing. Ideal for one‑off hires without a subscription.',
      features: [
        'Post one job listing',
        'Listing live for 30 days',
        'Basic analytics',
      ],
    },
    {
      name: 'Featured Listing',
      price: 999,
      duration: 1,
      target: 'recruiter',
      description: 'Make your job stand out with a highlighted placement for 30 days.',
      features: [
        'Boost one job to the top of search & feeds',
        'Targeted promotion by skills & location',
        'Highlighted listing for 30 days',
      ],
    },
    {
      name: 'Advertiser',
      price: 1499,
      duration: 1,
      target: 'advertiser',
      description: 'Promote educational courses or affiliate products on ProSangam. Create campaigns and track detailed metrics.',
      features: [
        'Create ad campaigns & sponsored posts',
        'Upload banners & track impressions, clicks & conversions',
        'Target ads by skills, location & experience',
      ],
    },
  ];

  // Load current subscriptions for the logged-in user
  useEffect(() => {
    async function load() {
      if (!user?.email) return;
      try {
        const mySubs = await fetchSubscriptions({ email: user.email });
        setSubs(Array.isArray(mySubs) ? mySubs : []);
      } catch (err) {
        console.error('Failed to load subscriptions', err);
        setSubs([]);
      }
    }
    load();
  }, [user?.email]);

  const handleSubscribe = async (plan) => {
    if (!user?.email) {
      setMessage('You must be logged in to subscribe.');
      return;
    }
    // Free plans are activated immediately without payment.  Paid plans
    // redirect to the payment page to complete checkout.
    if (plan.price === 0) {
      setLoading(true);
      setMessage('');
      try {
        const payload = {
          email: user.email,
          plan: plan.name,
          price: plan.price,
          features: plan.features,
          durationMonths: plan.duration,
        };
        await createSubscription(payload);
        // Refresh subscriptions list
        const mySubs = await fetchSubscriptions({ email: user.email });
        setSubs(Array.isArray(mySubs) ? mySubs : []);
        setMessage(`Subscribed to ${plan.name} successfully!`);
      } catch (err) {
        console.error('Failed to create subscription', err);
        setMessage('Failed to subscribe. Please try again later.');
      } finally {
        setLoading(false);
      }
    } else {
      // Redirect to payment page with plan and price in query params
      navigate(`/payment?plan=${encodeURIComponent(plan.name)}&price=${plan.price}`);
    }
  };

  return (
    <div className="container py-10 space-y-8">
      <h1 className="text-2xl md:text-3xl font-bold">Subscription Plans</h1>
      <p className="opacity-70 max-w-prose">
        Choose a plan that fits your needs. Free basic features are always included. Paid plans unlock advanced
        functionality like unlimited job postings, resume database access, early job access and boosted listings.
      </p>
      {message && <div className="p-3 bg-green-100 text-green-700 rounded-md">{message}</div>}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {plans
          // Only show plans that match the user's role.  For candidates,
          // display both the free plan (price zero) and any candidate‑targeted
          // paid plans.  For recruiters or advertisers, display only plans
          // targeted to their role.  Hide irrelevant free plans for non‑candidates.
          .filter((plan) => {
            const role = user?.role;
            if (!role) return false;
            if (role === 'candidate') {
              // Candidate sees free and candidate‑targeted plans
              if (plan.target === 'candidate' || plan.price === 0) return true;
              return false;
            }
            // Non‑candidate roles: show only plans targeted to this role
            return plan.target === role;
          })
          .map((plan) => (
            <div
              key={plan.name}
              className="border rounded-xl p-6 flex flex-col justify-between shadow-sm bg-white dark:bg-zinc-900"
            >
              <div>
                <h2 className="text-xl font-semibold mb-2">{plan.name}</h2>
                <p className="text-sm opacity-80 mb-3">{plan.description}</p>
                <p className="text-2xl font-bold mb-3">
                  {plan.price === 0 ? 'Free' : `₹${plan.price}`}
                </p>
                <ul className="space-y-1 list-disc list-inside text-sm">
                  {plan.features.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
              <button
                className="btn btn-primary mt-4"
                onClick={() => handleSubscribe(plan)}
                disabled={loading}
              >
                {plan.price === 0 ? 'Select' : 'Subscribe'}
              </button>
            </div>
          ))}
      </div>
      {subs.length > 0 && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold mb-3">Your Subscriptions</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full border">
              <thead className="bg-gray-100 dark:bg-zinc-800">
                <tr>
                  <th className="px-3 py-2 text-left text-sm font-medium">Plan</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">Price</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">Start</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">End</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {subs.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className="px-3 py-2 text-sm">{s.plan}</td>
                    <td className="px-3 py-2 text-sm">{s.price ? `₹${s.price}` : 'Free'}</td>
                    <td className="px-3 py-2 text-sm">{new Date(s.startDate).toLocaleDateString()}</td>
                    <td className="px-3 py-2 text-sm">{new Date(s.endDate).toLocaleDateString()}</td>
                    <td className="px-3 py-2 text-sm capitalize">{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}