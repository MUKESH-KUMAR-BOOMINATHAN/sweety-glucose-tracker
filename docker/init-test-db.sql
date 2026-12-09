-- Runs once, the first time the database volume is created.
-- Integration tests use this separate database so they never wipe dev data.
CREATE DATABASE sweety_test;
