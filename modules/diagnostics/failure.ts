/** Excludes arbitrary messages, bodies, URLs and provider codes; internal codes are explicitly enumerated. */
export function failureDiagnostic(error: unknown): { category: string; status?: number; code?: string } {
  const value = error as { name?: unknown; status?: unknown; statusCode?: unknown; code?: unknown; message?: unknown; cause?: { code?: unknown } } | null;
  const categories = ['Error', 'TypeError', 'TimeoutError', 'AbortError', 'SandboxError', 'NotFoundError', 'ConnectError', 'FilesystemError', 'APIError'];
  const category = typeof value?.name === 'string' && categories.includes(value.name) ? value.name : 'provider_error';
  const status = value?.status ?? value?.statusCode;
  const internalMessage=typeof value?.message==='string'&&(
    ['sprites_background_start_unknown','sprites_background_exited','sprites_url_not_private','invalid_run_keepalive',
      'harness_install_failed','harness_node_selection_failed','harness_version_mismatch'].includes(value.message)||
    /^runtime_request_failed_[1-5][0-9]{2}$/.test(value.message))?value.message:undefined;
  const commandTimeout=typeof value?.message==='string'&&/^Command timed out after [0-9]+ ms$/.test(value.message);
  if(commandTimeout)return {category:'TimeoutError',code:'sandbox_command_timeout'};
  const code = value?.code ?? value?.cause?.code ?? internalMessage;
  return { category, ...(typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599 ? { status } : {}), ...(typeof code === 'string' && (['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'UND_ERR_CONNECT_TIMEOUT'].includes(code)||code===internalMessage) ? { code } : {}) };
}
