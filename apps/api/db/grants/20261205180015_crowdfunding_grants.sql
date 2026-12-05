-- Up Migration
GRANT SELECT, INSERT, UPDATE, DELETE ON
  money.campaigns,
  money.campaign_pledges,
  money.escrow_contracts,
  money.contract_milestones,
  money.contract_events
TO wassla_app;

-- Down Migration
REVOKE SELECT, INSERT, UPDATE, DELETE ON
  money.campaigns,
  money.campaign_pledges,
  money.escrow_contracts,
  money.contract_milestones,
  money.contract_events
FROM wassla_app;
