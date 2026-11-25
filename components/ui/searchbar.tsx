
"use client";
import { useState, ChangeEvent, KeyboardEvent, RefObject } from "react";
import { Search, X } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { usePublicSearch } from "./SearchSuggestions";

export type SearchBarTag = {
  label: string;
  /** Optional destination. "" (default) keeps the tag a button that runs `onSearch(label)`. */
  href: string;
};

/** Default (CMS-editable) content: quick tags under the input and the input placeholder. */
export const SEARCH_BAR_DEFAULTS = {
  placeholder: "Search For...",
  tags: [
    { label: "Courses", href: "" },
    { label: "Services", href: "" },
    { label: "Nearby Counsellor", href: "" },
    { label: "Contact Us", href: "" },
  ] as SearchBarTag[],
};

type SearchBarProps = {
  color: string;
  onSearch?: (value: string) => void;
  className?: string;
  darkMode?: boolean;
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  onFocus?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  showTags?: boolean;
  onClear?: () => void;
  iconClassName?: string;
  inputClassName?: string;
  compact?: boolean;
  /** Quick tags shown under the input (defaults to SEARCH_BAR_DEFAULTS.tags). */
  tags?: SearchBarTag[];
  /** Input placeholder (defaults to SEARCH_BAR_DEFAULTS.placeholder). */
  placeholder?: string;
};

export const SearchBar = ({
  color,
  onSearch,
  className = "",
  value,
  darkMode,
  onChange,
  onFocus,
  onKeyDown,
  inputRef,
  showTags = true,
  onClear,
  iconClassName = "text-black",
  inputClassName = "text-black placeholder:text-black",
  compact = false,
  tags = SEARCH_BAR_DEFAULTS.tags,
  placeholder = SEARCH_BAR_DEFAULTS.placeholder,
}: SearchBarProps) => {
    const [internalSearchValue, setInternalSearchValue] = useState<string>("");
    const searchValue = value ?? internalSearchValue;
    const search = usePublicSearch(searchValue);

    const handleSubmit = () => {
      const value = searchValue.trim();
      if (value) { onSearch?.(value); search.submit(); }
    };

    return(
        <>
             {/* ========================================== */}
      {/* BOTTOM SEARCH BAR & QUICK TAGS */}
      {/* ========================================== */}
     <div className={`${className || ""}
      w-[calc(100%-32px)]
      rounded-4.25 ${compact ? "px-3 sm:px-5 pt-3 sm:pt-7.5 pb-2 sm:pb-4" : "px-5 pt-7.5 pb-4 sm:px-19.25"}
     shadow-sm sm:px-19.25`}
     style={{ backgroundColor: color }}
       onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) search.close(); }}
     >
        <div className="relative">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
          className="flex items-center gap-3 sm:gap-4 border-b 
        border-[#b9c1cc] pb-3 sm:pb-5">
          <Search className={`${compact ? "h-4 w-4 sm:h-5.5 sm:w-5.5" : "h-5.5 w-5.5"} font-thin shrink-0 ${iconClassName}`} />
          <input
            ref={inputRef ?? search.input}
            {...search.inputProps}
            type="text"
            value={searchValue}
            onChange={(event) => {
              setInternalSearchValue(event.target.value);
              onChange?.(event);
              search.changed();
            }}
            onFocus={() => { search.inputProps.onFocus(); onFocus?.(); }}
            onKeyDown={(event) => { search.inputProps.onKeyDown(event); onKeyDown?.(event); }}
            placeholder={placeholder}
            className={`min-w-0 w-full bg-transparent ${compact ? "text-xs sm:text-sm" : "text-sm"} font-thin outline-none ${inputClassName}`}
          />
          {searchValue && (
            <Button aria-label="Clear search" variant="unstyled"
              size="icon"
              type="button"
              onClick={() => { setInternalSearchValue(""); onClear?.(); search.close(); (inputRef ?? search.input).current?.focus(); }}
              className="shrink-0 text-white/30 transition-colors hover:text-white/70 bg-transparent hover:bg-transparent shadow-none border-0 size-auto p-0"
            >
              <X size={18} />
            </Button>
          )}
        </form>
        {search.panel}
        </div>

        {showTags && <div className="mt-4 sm:mt-7.5 flex flex-wrap items-center justify-center gap-3 sm:gap-6">
          {tags.map((tag, i) => {
            const tagClassName = `border-2 border-[#9098a580] hover:text-[#27282a] hover:cursor-pointer bg-transparent px-2.5 sm:px-4 
              py-1 sm:py-2 text-xs font-normal ${darkMode ? 'text-white!' : 'text-[#222b3c]'} transition-all
               hover:bg-[#afb6bf40]
               h-auto shadow-none`;
            return tag.href ? (
              <ButtonLink variant="unstyled" key={`${i}-${tag.label}`} href={tag.href} className={tagClassName}>
                {tag.label}
              </ButtonLink>
            ) : (
            <Button
              variant="unstyled"
              key={`${i}-${tag.label}`}
              type="button"
              onClick={() => { setInternalSearchValue(tag.label); onSearch?.(tag.label); search.changed(); (inputRef ?? search.input).current?.focus(); }}
              className={tagClassName}
            >
              {tag.label}
            </Button>
            );
          })}
        </div>}
      </div>
        </>
    )
}
