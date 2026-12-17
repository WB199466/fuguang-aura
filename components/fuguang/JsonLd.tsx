/**
 * 把 JSON-LD 塞进 RSC 的 <script type="application/ld+json">。
 *
 * JSON.stringify 后把 `<` 转义成 \u003c：标题/文案里万一出现 `</script>` 也不会提前闭合。
 */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  )
}
