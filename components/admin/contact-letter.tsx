"use client";

export function ContactLetter({publicId,recipient}:{publicId:string;recipient:string}) {
  return <button type="button" className="rounded-lg border border-orange-200 bg-white px-3 py-2 text-sm font-bold text-[#954605]"
    onClick={()=>window.dispatchEvent(new CustomEvent("timberx-contact-letter",{detail:{publicId,recipient}}))}>
    Написати в CRM
  </button>;
}
