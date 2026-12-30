import StarterKit from "@tiptap/starter-kit";

export const isSafeLink = (href: string) => /^(https?:|mailto:|tel:)/i.test(href);

/** The single definition of what a document may contain, used by the editor and the server. */
export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      // Pasted or imported links that lead nowhere here (relative, in-page) keep only their text.
      isAllowedUri: isSafeLink,
    },
  }),
];
