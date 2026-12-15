"""Read-only, count-only integrity audit for the team's live PostgreSQL database.
Run from the repository root by piping into Django's shell; never in CI.
"""
from django.db import connection, transaction


CHECKS = [
    ('Course records', 'SELECT COUNT(*) FROM public."Class"', False),
    ('Courses missing ID', 'SELECT COUNT(*) FROM public."Class" WHERE courseid IS NULL', True),
    ('Courses missing name', '''SELECT COUNT(*) FROM public."Class"
        WHERE classname IS NULL OR btrim(classname) = '' ''', True),
    ('Duplicate course ID groups', '''SELECT COUNT(*) FROM (
        SELECT courseid FROM public."Class" WHERE courseid IS NOT NULL
        GROUP BY courseid HAVING COUNT(*) > 1) AS duplicates''', True),
    ('Courses missing code (optional field)', '''SELECT COUNT(*) FROM public."Class"
        WHERE coursecode IS NULL OR btrim(coursecode) = '' ''', False),
    ('Courses missing professor (optional field)', '''SELECT COUNT(*) FROM public."Class"
        WHERE professor IS NULL OR btrim(professor) = '' ''', False),
    ('Review records', 'SELECT COUNT(*) FROM public."Reviews"', False),
    ('Reviews without a valid course', '''SELECT COUNT(*) FROM public."Reviews" r
        LEFT JOIN public."Class" c ON c.courseid = r.courseid
        WHERE c.courseid IS NULL''', True),
    ('Reviews with a non-null author ID that has no profile', '''SELECT COUNT(*) FROM public."Reviews" r
        LEFT JOIN public.profiles p ON p.id = r.author_profile_id
        WHERE r.author_profile_id IS NOT NULL AND p.id IS NULL''', True),
    ('Reviews with no linked author (nullable; may be legacy)', '''SELECT COUNT(*)
        FROM public."Reviews" WHERE author_profile_id IS NULL''', False),
    ('Reviews with any non-null rating outside 1-5', '''SELECT COUNT(*) FROM public."Reviews"
        WHERE overallrating NOT BETWEEN 1 AND 5
           OR groupvssolo NOT BETWEEN 1 AND 5
           OR projectvstest NOT BETWEEN 1 AND 5
           OR inclassvsoutofclass NOT BETWEEN 1 AND 5
           OR workload_out_of_class NOT BETWEEN 1 AND 5''', True),
    ('Profiles with invalid roles', '''SELECT COUNT(*) FROM public.profiles
        WHERE role IS NULL OR role NOT IN ('student', 'professor')''', True),
]


def run_audit():
    if connection.vendor != 'postgresql':
        raise RuntimeError('Audit stopped: expected live PostgreSQL, not SQLite.')
    findings = []
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute('SET TRANSACTION READ ONLY')
            cursor.execute('SHOW transaction_read_only')
            if cursor.fetchone()[0] != 'on':
                raise RuntimeError('Audit stopped: transaction is not read-only.')
            cursor.execute("SET LOCAL statement_timeout = '15000ms'")
            for label, sql, should_be_zero in CHECKS:
                cursor.execute(sql)
                findings.append((label, cursor.fetchone()[0], should_be_zero))
    print('\nRATE MY CLASS - DATABASE INTEGRITY AUDIT')
    print('PostgreSQL read-only transaction verified; aggregate counts only.\n')
    for label, count, should_be_zero in findings:
        status = ('PASS' if count == 0 else 'CHECK') if should_be_zero else 'INFO'
        print(f'{status:5} {label}: {count}')
    if findings[0][1] == 0:
        print('\nCHECK: no course records found; verify database configuration.')
    elif any(count for _, count, zero in findings if zero):
        print('\nAudit completed. Nonzero integrity checks require investigation.')
    else:
        print('\nAudit completed. All checked integrity conditions passed.')


# Django's shell executes piped input in its own namespace.
run_audit()
