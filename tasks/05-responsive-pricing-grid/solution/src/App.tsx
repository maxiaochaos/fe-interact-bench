import { useState } from 'react';
import { PLANS, type PricingPlan } from './plans';

type BillingCycle = 'monthly' | 'annual';

export default function App() {
  const [billing, setBilling] = useState<BillingCycle>('monthly');
  const [selectedId, setSelectedId] = useState<string>(PLANS[0].id);
  const [checkoutStatus, setCheckoutStatus] = useState<string>('');

  const selectedPlan: PricingPlan =
    PLANS.find((p) => p.id === selectedId) ?? PLANS[0];

  const getPrice = (plan: PricingPlan) =>
    billing === 'monthly' ? plan.monthlyPrice : plan.annualPrice;

  return (
    <>
      <main className="page">
        <header className="header">
          <h1>Pricing Plans</h1>
          <p className="subtitle">
            Predictable infrastructure pricing engineered for extreme content and mobile viewports.
          </p>

          <div className="billing-toggle" role="group" aria-label="Billing cycle">
            <button
              type="button"
              className={`toggle-btn ${billing === 'monthly' ? 'is-active' : ''}`}
              aria-pressed={billing === 'monthly'}
              onClick={() => setBilling('monthly')}
            >
              Monthly
            </button>
            <button
              type="button"
              className={`toggle-btn ${billing === 'annual' ? 'is-active' : ''}`}
              aria-pressed={billing === 'annual'}
              onClick={() => setBilling('annual')}
            >
              Annual
            </button>
          </div>
        </header>

        {checkoutStatus && (
          <p role="status" className="checkout-status">
            {checkoutStatus}
          </p>
        )}

        <section className="pricing-grid" aria-label="Available plans">
          {PLANS.map((plan) => {
            const isSelected = plan.id === selectedPlan.id;
            return (
              <article
                key={plan.id}
                className={`plan-card ${isSelected ? 'is-selected' : ''}`}
              >
                <div className="plan-body">
                  <div className="plan-badge-row">
                    <span className="plan-short">{plan.shortName}</span>
                    {isSelected && <span className="selected-pill">Selected</span>}
                  </div>
                  <h2 className="plan-title">{plan.displayName}</h2>
                  <p className="plan-price">{getPrice(plan)}</p>
                  <p className="plan-tagline">{plan.tagline}</p>

                  <ul className="feature-list">
                    {plan.features.map((feat, i) => (
                      <li key={i} className="feature-item">
                        {feat}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="plan-footer">
                  <button
                    type="button"
                    className={`select-btn ${isSelected ? 'is-selected' : ''}`}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedId(plan.id);
                      setCheckoutStatus('');
                    }}
                  >
                    Select {plan.shortName}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      </main>

      <aside
        className="sticky-bar"
        role="region"
        aria-label="Selected plan summary"
      >
        <div className="sticky-bar-inner">
          <div className="sticky-info">
            <span className="sticky-label">Selected: {selectedPlan.shortName}</span>
            <span className="sticky-price">{getPrice(selectedPlan)}</span>
          </div>
          <button
            type="button"
            className="checkout-btn"
            onClick={() =>
              setCheckoutStatus(
                `Checkout started for ${selectedPlan.shortName} (${getPrice(selectedPlan)}).`,
              )
            }
          >
            Continue to Checkout
          </button>
        </div>
      </aside>
    </>
  );
}
