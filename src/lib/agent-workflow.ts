export const AGENT_WORKFLOW_STATUSES = ['requested', 'assigned', 'accepted', 'in_progress', 'proof_submitted', 'confirmed', 'cancelled'] as const;

export type AgentWorkflowStatus = (typeof AGENT_WORKFLOW_STATUSES)[number];

export function canAdvanceAgentWorkflow(from: AgentWorkflowStatus, to: AgentWorkflowStatus): boolean {
  const order: AgentWorkflowStatus[] = ['requested', 'assigned', 'accepted', 'in_progress', 'proof_submitted', 'confirmed'];
  if (to === 'cancelled') return from !== 'confirmed';
  return order.indexOf(to) === order.indexOf(from) + 1;
}

export const AGENT_WORKFLOW_LABELS: Record<AgentWorkflowStatus, string> = {
  requested: 'Request received',
  assigned: 'Agent assigned',
  accepted: 'Agent accepted',
  in_progress: 'Fulfillment in progress',
  proof_submitted: 'Proof submitted',
  confirmed: 'Customer confirmed',
  cancelled: 'Cancelled',
};
