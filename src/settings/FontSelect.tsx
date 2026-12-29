import { Select } from "@base-ui/react/select";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { FONT_GROUPS, FONT_PRESETS, type FontPreset, loadFont } from "./fonts";

const sampleOf = (font: FontPreset) => {
  const preset = FONT_PRESETS[font];
  return "sample" in preset ? preset.sample : undefined;
};

export function FontSelect({
  setting,
  value,
  onValueChange,
  labelledBy,
}: {
  setting: keyof typeof FONT_GROUPS;
  value: FontPreset;
  onValueChange: (value: FontPreset) => void;
  labelledBy: string;
}) {
  const groups = FONT_GROUPS[setting];
  return (
    <Select.Root
      value={value}
      onValueChange={(font) => font && onValueChange(font)}
      onOpenChange={(open) => {
        if (open) groups.forEach((group) => group.fonts.forEach(loadFont));
      }}
    >
      <Select.Trigger
        aria-labelledby={labelledBy}
        className="flex h-7 max-w-48 items-center gap-2 border bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
      >
        <Select.Value className="truncate">{(font: FontPreset) => FONT_PRESETS[font].label}</Select.Value>
        <CaretDownIcon className="size-3 shrink-0 text-muted-foreground" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner align="end" sideOffset={4} alignItemWithTrigger={false} className="z-50 outline-none">
          <Select.Popup className="max-h-[min(24rem,var(--available-height))] min-w-(--anchor-width) overflow-y-auto bg-popover pb-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none">
            {groups.map((group) => (
              <Select.Group key={group.label}>
                <Select.GroupLabel className="px-2 pt-3 pb-1 text-xs text-muted-foreground">{group.label}</Select.GroupLabel>
                {group.fonts.map((font) => (
                  <Select.Item
                    key={font}
                    value={font}
                    className="flex cursor-default items-center gap-2 px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground max-md:py-2.5"
                  >
                    <span className="size-3.5 shrink-0">
                      <Select.ItemIndicator>
                        <CheckIcon className="size-3.5" />
                      </Select.ItemIndicator>
                    </span>
                    <Select.ItemText style={{ fontFamily: FONT_PRESETS[font].stack || undefined }}>
                      {FONT_PRESETS[font].label}
                    </Select.ItemText>
                    {sampleOf(font) && (
                      <span aria-hidden className="ml-auto pl-4 text-muted-foreground" style={{ fontFamily: FONT_PRESETS[font].stack }}>
                        {sampleOf(font)}
                      </span>
                    )}
                  </Select.Item>
                ))}
              </Select.Group>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
