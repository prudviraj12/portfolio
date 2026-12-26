import { ADMIN_HOME, AdminPage, ButtonLink } from '@/features/admin/ui';
import styles from './admin.module.css';

export default function AdminNotFound() {
  return (
    <AdminPage
      title="There is nothing at this address"
      lead="The entry may have been deleted, or the address has a typo."
    >
      <div className={styles.actions}>
        <ButtonLink href={ADMIN_HOME}>Go to the overview</ButtonLink>
      </div>
    </AdminPage>
  );
}
