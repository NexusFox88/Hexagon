// Parse the entire request, never search agent context for verbs. This is input
// normalization only. A wake from an editor tool cannot confer operator approval.
export function command(blocks) {
  if (
    !Array.isArray(blocks) ||
    !blocks.length ||
    blocks.some((b) => b.type !== 'text' || typeof b.text !== 'string')
  )
    return '';
  let value = blocks[0].text.trim();
  if (value.startsWith('<t3_code_instructions>')) {
    if (
      blocks.length > 2 ||
      (blocks[1] &&
        (!blocks[1].text.startsWith('<runtime_info>') || blocks[1].text.includes('<user_request>')))
    )
      return '';
    const parts = value.split('<user_request>');
    if (
      parts.length !== 2 ||
      !parts[0].trimEnd().endsWith('</t3_code_instructions>') ||
      !parts[1].endsWith('</user_request>')
    )
      return '';
    value = parts[1].slice(0, -'</user_request>'.length).trim();
  } else if (blocks.length !== 1) return '';
  const notice =
    "[T3 Code: this message came through T3 Code's tools, not from the user typing in this chat.]";
  if (value.startsWith(notice + '\n')) value = value.slice(notice.length).trim();
  return ['status', 'check', 'help'].includes(value) ? value : '';
}
