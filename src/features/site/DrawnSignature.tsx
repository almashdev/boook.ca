import Image from 'next/image';

// The signature a person drew, under the text they signed. A signature on paper has no drawing, so nothing shows.
export function DrawnSignature({ png, name, on }: { png: string | null | undefined; name: string | null; on: string | null }) {
  if (!png || !name) return null;
  return (
    <figure className="mt-4"><Image src={png} alt={`Signature of ${name}`} width={300} height={90} unoptimized className="h-20 w-auto" />
      <figcaption className="text-xs text-gray-600">Signed by {name}{on ? ` on ${on}` : ''}</figcaption></figure>
  );
}
