'use client';

import {
  RoomServiceBookingStep,
  RoomServiceBookingStepProps,
} from './RoomServiceBookingStep';

type AfterHoursProps = Omit<RoomServiceBookingStepProps, 'mode'>;

export function AfterHoursBookingStep(props: AfterHoursProps) {
  return <RoomServiceBookingStep mode="AFTER_HOURS" {...props} />;
}
