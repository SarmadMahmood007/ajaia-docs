import StarterKit from "@tiptap/starter-kit";

/** The single definition of what a document may contain, used by the editor and the server. */
export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
  }),
];
