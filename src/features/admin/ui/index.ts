/**
 * The interface kit of the private dashboard. Import everything from here:
 * `import { AdminPage, Field, TextInput } from '@/features/admin/ui'`.
 *
 * Works only inside the dashboard layout, which provides the colours, sizes and the toast region.
 */
export { AdminPage, PageSection, type AdminPageProps, type PageSectionProps } from './AdminPage';
export { adminApi, ApiError, authApi, describeError, SESSION_ENDED_EVENT, type ApiOptions } from './api';
export {
  Button,
  ButtonLink,
  IconButton,
  type ButtonLinkProps,
  type ButtonProps,
  type ButtonVariant,
  type IconButtonProps,
} from './Button';
export { Checkbox, type CheckboxProps } from './Checkbox';
export { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog';
export { cx } from './cx';
export { DataList, DataRow, type DataListProps, type DataRowProps } from './DataList';
export { DateTime } from './DateTime';
export { Dialog, DialogActions, type DialogProps } from './Dialog';
export { EmptyState, type EmptyStateProps } from './EmptyState';
export {
  Field,
  FieldGroup,
  focusFirstError,
  useFieldLink,
  type FieldGroupProps,
  type FieldProps,
} from './Field';
export { formatDate, formatDateTime, plural, type Moment } from './format';
export { Notice, type NoticeProps, type Tone } from './Notice';
export { ADMIN_HOME, safeReturnPath, SIGN_IN_PATH, signInPath } from './paths';
export { Repeater, type RepeaterProps } from './Repeater';
export { Select, type SelectOption, type SelectProps } from './Select';
export { PUBLISH_WORDS, publishState, StatusBadge, type PublishState } from './StatusBadge';
export { Switch, type SwitchProps } from './Switch';
export { TextArea, type TextAreaProps } from './TextArea';
export { PasswordInput, TextInput, type TextInputProps } from './TextInput';
export { ToastProvider, useToast, type ToastInput } from './Toast';
export { Toolbar, type ToolbarProps } from './Toolbar';
export { hasUnsavedChanges, leaveOnPurpose, useUnsavedChanges } from './unsaved';
