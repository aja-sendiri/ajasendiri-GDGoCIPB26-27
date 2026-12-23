import * as React from 'react';
import { cn } from 'cn';
import { OTPInput, OTPInputContext, type OTPInputProps } from 'input-otp';
import { InputOTPMetaContext, useInputOTPMeta } from './input-otp-context';

export type InputOTPRootProps = OTPInputProps & {
  readonly ref?: React.Ref<HTMLInputElement>;
  readonly isInvalid?: boolean;
  readonly isDisabled?: boolean;
};

function InputOTPRoot({
  ref,
  className,
  containerClassName,
  isInvalid = false,
  isDisabled = false,
  disabled,
  ...props
}: InputOTPRootProps) {
  const effectiveDisabled = Boolean(disabled ?? isDisabled);
  const metaValue = React.useMemo(
    () => ({ isInvalid, isDisabled: effectiveDisabled }),
    [isInvalid, effectiveDisabled],
  );

  return (
    <InputOTPMetaContext.Provider value={metaValue}>
      <OTPInput
        ref={ref}
        data-slot="input-otp"
        disabled={effectiveDisabled}
        aria-invalid={isInvalid || undefined}
        containerClassName={cn(
          'group/input-otp flex items-center justify-center gap-3 has-disabled:opacity-50',
          containerClassName,
        )}
        className={cn(
          'cursor-text disabled:cursor-not-allowed',
          className,
        )}
        {...props}
      />
    </InputOTPMetaContext.Provider>
  );
}

function InputOTPGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="input-otp-group"
      className={cn('flex items-center gap-2', className)}
      {...props}
    />
  );
}

export interface InputOTPSlotProps extends React.ComponentProps<'div'> {
  readonly index: number;
}

function InputOTPSlot({ index, className, ...props }: InputOTPSlotProps) {
  const inputOTPContext = React.useContext(OTPInputContext);
  const { isInvalid, isDisabled } = useInputOTPMeta();
  const slot = inputOTPContext.slots[index];
  const char = slot?.char ?? null;
  const placeholderChar = slot?.placeholderChar ?? null;
  const hasFakeCaret = slot?.hasFakeCaret ?? false;
  const isActive = slot?.isActive ?? false;
  const isFilled = char !== null;

  return (
    <div
      data-slot="input-otp-slot"
      data-active={isActive ? 'true' : undefined}
      data-filled={isFilled ? 'true' : undefined}
      data-invalid={isInvalid ? 'true' : undefined}
      data-disabled={isDisabled ? 'true' : undefined}
      className={cn(
        'relative flex size-12 cursor-default items-center justify-center rounded-xl border border-input bg-card font-mono text-lg font-semibold text-foreground shadow-xs transition-[border-color,box-shadow,background-color] tabular-nums select-none sm:size-13 dark:bg-input/30',
        isFilled ? 'border-primary/45' : null,
        isActive ? 'z-10 border-ring ring-1 ring-ring/40' : null,
        isInvalid
          ? 'border-destructive ring-1 ring-destructive/20 dark:border-destructive dark:ring-destructive/40'
          : null,
        isDisabled ? 'cursor-not-allowed' : null,
        className,
      )}
      {...props}
    >
      {char !== null ? (
        <span>{char}</span>
      ) : placeholderChar !== null ? (
        <span className="text-muted-foreground/60">{placeholderChar}</span>
      ) : null}
      {hasFakeCaret ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <span
            className={cn(
              'h-5 w-0.5 animate-caret-blink rounded-full motion-reduce:animate-none',
              isInvalid ? 'bg-destructive' : 'bg-primary',
            )}
          />
        </div>
      ) : null}
    </div>
  );
}

function InputOTPSeparator({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      role="separator"
      aria-hidden="true"
      data-slot="input-otp-separator"
      className={cn('h-0.5 w-3 shrink-0 rounded-full bg-border', className)}
      {...props}
    />
  );
}

export const InputOTP = Object.assign(InputOTPRoot, {
  Group: InputOTPGroup,
  Slot: InputOTPSlot,
  Separator: InputOTPSeparator,
});
