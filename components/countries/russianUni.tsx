import HeadingOfCard from "@/components/ui/HeadingOfCard";

/** Original heading; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = { prefix: "Top Universities in ", title: "Russia" };

export const RussianUni = ({ prefix = DEFAULT_CONTENT.prefix, title = DEFAULT_CONTENT.title }: { prefix?: string; title?: string } = {}) => {
    return (
        <>
            <HeadingOfCard prefix={prefix} type="bold" title={title} italic={true}/>
        </>
    )
}
