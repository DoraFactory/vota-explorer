export const steps: Record<string, [string, string, string, string]> = {
  checking: ['Checking account protection', 'Reading the current testnet policy before choosing the signing method.', '正在检查账户保护状态', '正在读取测试网状态，确定这笔交易需要哪种签名。'],
  checkingSigner: ['Checking PQC Signer', 'Checking the extension and this account’s connection before requesting approval.', '正在检查 PQC 签名器', '正在检查插件和账户连接，完成后会请求确认。'],
  connect: ['Connect PQC Signer', 'Follow the instructions in the PQC Signer window to connect your account.', '连接 PQC 签名器', '请在 PQC 签名器窗口中按提示完成账户连接。'],
  pqc: ['Confirm in PQC Signer', 'Review the operation, recipient or validator, amount and fee. If the window is hidden, open PQC Signer from the Chrome toolbar and select “Return to open request”.', '请在 PQC 插件中确认', '请核对操作、收款人或验证人、金额和手续费。如果看不到确认窗口，请从 Chrome 工具栏打开 PQC Signer，点击「返回未完成的请求」。'],
  verifying: ['Checking the approved transaction', 'Verifying signatures and checking that the account state has not changed.', '正在核对已确认的交易', '正在验证签名，并检查账户状态是否发生变化。'],
  keplr: ['Confirm in Keplr', 'Approve the same transaction in Keplr. Keep the fee and memo unchanged.', '请在 Keplr 中确认', '请在 Keplr 弹窗中确认同一笔交易，保持费用和备注不变。'],
  classic: ['Confirm in your wallet', 'This account does not require PQC. Continue with your connected wallet.', '请在钱包中确认', '此账户当前无需 PQC 签名，请在已连接的钱包中确认。'],
  submitting: ['Waiting for confirmation', 'Submitting once and checking the result. Please do not repeat the operation.', '等待链上确认', '正在提交并查询结果，请勿重复操作。'],
  confirmed: ['Transaction confirmed', 'The transaction is included. Refresh account status to check protection activation.', '交易已确认', '交易已入块。刷新账户状态，查看保护是否已生效。'],
  pending: ['Waiting for a transaction result', 'The transaction hash is saved. Use Check result; do not send again.', '等待交易结果', '已保存交易哈希，请使用“查询结果”，不要再次发送。'],
  rejected: ['Transaction rejected', 'The node rejected this transaction. See the reason below.', '交易被拒绝', '节点拒绝了这笔交易，原因见下方。'],
  failed: ['Transaction failed', 'The transaction was included but did not execute successfully.', '交易执行失败', '交易已入块，但未成功执行。'],
  done: ['Ready', 'You can continue.', '已完成', '可以继续下一步。'],
  error: ['Operation stopped', 'No automatic retry will be made. If a hash was saved, check its result before trying again.', '操作已停止', '不会自动重试。如果已保存交易哈希，请先查询结果。'],
};

const signerErrorsZh: Record<string, string> = {
  'Another approval is open. Complete or close it first.': '已有一个审批窗口。请先完成或关闭该请求，再重试。',
  'Connection interrupted. Reconnect in Explorer.': '连接已中断，请重新连接 PQC 签名器。',
  'Signer request interrupted. Reopen the request in Explorer.': '签名器请求已中断，请重新发起请求。',
  'Block time is outside the allowed range. Check your system clock and whether the testnet node is up to date.': '区块时间超出允许范围。请检查电脑的系统时间，并确认测试网节点已同步。',
};
export function signerErrorText(message: string, chinese: boolean) {
  return chinese ? signerErrorsZh[message] ?? message : message;
}
