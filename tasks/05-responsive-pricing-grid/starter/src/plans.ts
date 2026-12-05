export interface PricingPlan {
  id: string;
  shortName: string;
  displayName: string;
  monthlyPrice: string;
  annualPrice: string;
  tagline: string;
  features: string[];
}

export const PLANS: PricingPlan[] = [
  {
    id: 'starter',
    shortName: 'Starter',
    displayName: 'Starter Workspace',
    monthlyPrice: '$29/mo',
    annualPrice: '$290/yr',
    tagline:
      'Ideal for solo builders testing deterministic frontend pipelines with endpoint https://api.starter-cluster-000001234567890.internal.example.com/v1/webhooks.',
    features: [
      'Up to 10,000 automated runs/month',
      'Token prefix: fe_bench_live_0000000000000000000000000000000000000001',
      'Email support within 24 hours',
    ],
  },
  {
    id: 'pro',
    shortName: 'Pro',
    displayName: 'Pro Collaboration Suite',
    monthlyPrice: '$99/mo',
    annualPrice: '$990/yr',
    tagline:
      'Multi-model evaluation with SupercalifragilisticexpialidociousObservabilityAndRegressionTracking enabled out of the box.',
    features: [
      'Unlimited parallel Playwright workers',
      'Audit ID: 9999999999999999999999999999999999999999999999999999',
      'Custom OpenAI-compatible model gateways',
    ],
  },
  {
    id: 'enterprise',
    shortName: 'Enterprise',
    displayName:
      'SupercalifragilisticexpialidociousEnterpriseOrchestrationPlatformTier',
    monthlyPrice: '$1,999,999/mo',
    annualPrice: '$19,999,999/yr',
    tagline:
      'Dedicated VPC deployment at https://billing.enterprise-internal-cluster-000192837465.example.com/v2/invoices/999999999999999999999999999999.',
    features: [
      '99.99999999999999999999% SLA with dedicated hardware isolation',
      'Compliance bundle: SOC2TypeII_ISO27001_HIPAA_WCAG21AA_VERIFIED_2026',
      '24/7 dedicated engineering support',
    ],
  },
];
