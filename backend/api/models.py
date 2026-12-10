from django.db import models

class Course(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="courseid")
    title = models.TextField(db_column="classname")
    professor = models.TextField(null=True, db_column="professor")
    gen_ed = models.TextField(null=True, db_column="geneds")
    semester = models.TextField(null=True, db_column="semester")
    year = models.IntegerField(null=True, db_column="year")
    code = models.TextField(null=True, db_column="coursecode")
    email = models.TextField(null=True, db_column="email")

    class Meta:
        managed = False
        db_table = "Class"


class Profile(models.Model):
    id = models.UUIDField(primary_key=True)
    full_name = models.TextField(null=True)
    role = models.TextField()

    @property
    def is_authenticated(self):
        return True

    class Meta:
        managed = False
        db_table = "profiles"


class Review(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="reviewid")
    course = models.ForeignKey(
        Course,
        on_delete=models.DO_NOTHING,
        db_column="courseid",
    )
    author = models.ForeignKey(
        Profile,
        null=True,
        on_delete=models.SET_NULL,
        db_column="author_profile_id",
    )
    overall_rating = models.SmallIntegerField(null=True, db_column="overallrating")
    group_vs_solo = models.SmallIntegerField(null=True, db_column="groupvssolo")
    presentations = models.SmallIntegerField(null=True, db_column="projectvstest")
    workload_in_class = models.SmallIntegerField(null=True, db_column="inclassvsoutofclass")
    workload_out_of_class = models.SmallIntegerField(null=True, db_column="workload_out_of_class")
    comment = models.TextField(blank=True, null=True, db_column="reviewbody")
    anonymous = models.BooleanField(default=False, null=True, db_column="isanon")
    created_at = models.DateTimeField(auto_now_add=True, null=True, db_column="dateposted")

    class Meta:
        managed = False
        db_table = "Reviews"
